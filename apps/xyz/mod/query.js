/**
The query module exports the [SQL] query method to pass queries to dbs connections configured in the XYZ process environment.

@requires /utils/dbs
@requires /utils/logger
@requires /utils/sqlFilter
@requires /utils/telemetry
@requires /workspace/cache
@requires /workspace/getLayer
@requires /workspace/getLocale
@requires /workspace/getTemplate

@module /query
*/

import dbs_connections from './utils/dbs.js';
import logger from './utils/logger.js';
import sqlFilter from './utils/sqlFilter.js';
import { setRequestAttributes } from './utils/telemetry.js';
import workspaceCache from './workspace/cache.js';
import composeObj from './workspace/composeObj.js';
import getLayer from './workspace/getLayer.js';
import getLocale from './workspace/getLocale.js';
import getTemplate from './workspace/getTemplate.js';

/**
@function query
@async

@description
The [SQL] query method requests a query template from the getTemplate method and checks whether the requesting user is permitted to execute the query.

The layerQuery() method must be awaited to check whether params are referenced in a role restricted JSON layer.

An inline query template, defined in a layer or locale, should only be executed if the layer or locale composed for the requesting user references its key, see the inlineTemplateAccess method. A warning is logged for a request which does not reference it. With the INLINE_QUERY_TEMPLATES=strict xyzEnv a 403 is sent instead.

A template with an authorize method is checked with the request params, including the request body and the layer composed for the requesting user. The location write templates are authorized by the layer config, eg. location_update requires editable infoj entries. A 403 is sent if the authorize method returns an Error. With the LOCATION_WRITES=legacy xyzEnv a warning is logged instead and the query is executed.

The query method assigns and checks the dbs connection for the query template.

A query string must returned from the getQueryFromTemplate() method.

The query and SQL params to be substituted in the database process are send to the dbs_connection.

The dbs_connection is called with a params object holding the query, variables, statement timeout, and nonblocking flag. The res.locals object is assigned as params.locals, so that a composing host can hand values set by its middleware to a dbs_connection it replaced. Clients cannot write to res.locals.

The rows returned from the dbs_connection are then passed to the sendRows() method.

@param {req} req HTTP request.
@param {res} res HTTP response.
@property {Object} req.params Request params.
@property {Object} [params.user] Requesting user.
@property {Array} [user.roles] User roles.
@property {boolean} [params.value_only] Return a single value from one row.
@property {boolean} [params.reduce] Reduce query response to a values array.
@property {boolean} [params.nonblocking] Execute a nonblocking query.
*/
export default async function query(req, res) {
  Object.assign(req.params, req._params);

  // Get workspace from cache.
  req.params.workspace = await workspaceCache();

  // Assign reserved request params.
  Object.assign(req.params, {
    infojMap: new Map(),
    missing: [],
    optional: new Set(['viewport', 'filter']),
    SQL: [],
  });

  await layerQuery(req, res);

  // The layerQuery method will have sent an error response.
  if (res.finished) return;

  // Must be run after the layerQuery method since the query template could be defined within the layer [template].
  const template = await composeObj(
    { template: req.params.template },
    req.params.user,
  );

  if (template instanceof Error) {
    console.log(template.message);
    res
      .status(400)
      .setHeader('Content-Type', 'text/plain')
      .send(template.message);
    return;
  }

  if (req.body) {
    // Assign body to params to enable reserved %{body} parameter.
    req.params.body = req.params.stringifyBody
      ? JSON.stringify(req.body)
      : req.body;
  }

  const denied = await templateAccess(req, template);

  if (denied) {
    res
      .status(denied.status)
      .setHeader('Content-Type', 'text/plain')
      .send(denied.message);
    return;
  }

  // Use layer dbs if defined, or workspace dbs, or provided dbs in the query.
  template.dbs ??= req.params.layer?.dbs || req.params.workspace.dbs;

  // Validate that the dbs string exists as a stored connection method in dbs_connections.
  if (!Object.hasOwn(dbs_connections, template.dbs)) {
    res
      .status(400)
      .setHeader('Content-Type', 'text/plain')
      .send('Failed to validate database connection method.');
    return;
  }

  template.value_only ??= req.params.value_only;

  template.reduce ??= req.params.reduce;

  template.nonblocking ??= req.params.nonblocking;

  setRequestAttributes({
    'xyz.query.template': template.key ?? req.params.template,
    'xyz.layer': req.params.layer?.key,
    'xyz.dbs': template.dbs,
  });

  logger(req.params, 'query_params');

  const query = getQueryFromTemplate(req, template);

  if (query instanceof Error) {
    res.status(400).setHeader('Content-Type', 'text/plain').send(query.message);
    return;
  }

  logger(query, 'query');

  // The dbs module ignores params.locals, which a connection replaced by the host may read.
  const params = {
    locals: res.locals,
    nonblocking: template.nonblocking,
    query,
    timeout: template.statement_timeout,
    variables: req.params.SQL,
  };

  // Nonblocking queries will not wait for results but return once the query is sent.
  if (template.nonblocking) {
    const connected = await dbs_connections[template.dbs](params);

    if (connected instanceof Error) {
      return res
        .status(503)
        .setHeader('Content-Type', 'text/plain')
        .send('Failed to connect to database.');
    }

    return res
      .status(202)
      .send(`Non blocking request sent at ${new Date().toISOString()}.`);
  }

  const rows = await dbs_connections[template.dbs](params);

  sendRows(res, template, rows);
}

/**
@function templateAccess
@async

@description
Checks whether the requesting user may execute the query template.

- A layer template requires a layer param [400].
- An admin template requires an admin user [401].
- An inline query template must be referenced in the layer or locale composed for the user, see the inlineTemplateAccess method [403].
- A template with an authorize method must permit the request params, see the authorizeTemplate method [403].

@param {req} req HTTP request.
@param {object} template Request template.
@property {boolean} [template.layer] The template requires a layer param.
@property {boolean} [template.admin] The template requires an admin user.
@returns {Promise<{status: number, message: string}|undefined>} The status and message of a denied request.
*/
async function templateAccess(req, template) {
  if (template.layer && !req.params.layer) {
    return {
      status: 400,
      message: `${req.params.template} query requires a valid layer request parameter.`,
    };
  }

  if (template.admin && !req.params.user?.admin) {
    return {
      status: 401,
      message: `${req.params.template} query requires admin credentials.`,
    };
  }

  const denied =
    (await inlineTemplateAccess(req, template)) ||
    authorizeTemplate(req, template);

  if (denied) return { status: 403, message: denied.message };
}

/**
@function authorizeTemplate

@description
Write templates check the request against the layer composed for the user, eg. location_update requires editable infoj entries. The authorize method of the template returns an Error if the request is not permitted.

The LOCATION_WRITES=legacy xyzEnv permits writes which are not authorized by the layer config. A warning is logged for each such write.

@param {req} req HTTP request.
@param {object} template Request template.
@property {function} [template.authorize] Returns an Error if the request params are not permitted.
@returns {Error|undefined} The Error of a denied request.
*/
function authorizeTemplate(req, template) {
  if (typeof template.authorize !== 'function') return;

  const denied = template.authorize(req.params);

  if (!(denied instanceof Error)) return;

  if (xyzEnv.LOCATION_WRITES === 'legacy') {
    console.warn(
      `LOCATION_WRITES=legacy permitted an unauthorized write. ${denied.message}`,
    );
    return;
  }

  return denied;
}

/**
@function inlineTemplateAccess
@async

@description
An inline query template is defined in a layer or locale and registered in the shared workspace.templates{} object, which every user can request. The template may come from a role restricted object, eg. an infoj entry, which is registered by the composition for a user with the role.

The template should only be executed if the object composed for the requesting user references the template key. The layer composed by the layerQuery method is checked first, then the locale of the locale param, or the workspace.locale without a locale param. The composition removes objects which the user may not access, so their references are removed with them.

A request for an inline query template which is not referenced is executed and a warning is logged, so that views and plugins which query an inline template without its layer or locale keep working in a patch release. The INLINE_QUERY_TEMPLATES=strict xyzEnv denies such requests.

@param {req} req HTTP request.
@param {object} template Request template.
@property {string} [template._type] The template is an inline query template if the _type is 'template'.
@property {object} [params.layer] The layer composed for the user by the layerQuery method.
@property {string|array} [params.locale] The locale key, or the keys of a nested locale.
@returns {Promise<Error|undefined>} The Error of a denied request.
*/
async function inlineTemplateAccess(req, template) {
  if (template._type !== 'template') return;

  const key = req.params.template;

  if (referencesKey(req.params.layer, key)) return;

  const localeParam = req.params.locale;

  // The locale is composed from locale keys only. Without a locale param, the workspace.locale is composed, as in the getLayer method.
  if (
    localeParam === undefined ||
    typeof localeParam === 'string' ||
    Array.isArray(localeParam)
  ) {
    const locale = await getLocale({
      locale: localeParam,
      user: req.params.user,
    });

    if (!(locale instanceof Error) && referencesKey(locale, key)) return;
  }

  const unreferenced = new Error(
    `${key} query template is not referenced in the layer or locale of the request.`,
  );

  if (xyzEnv.INLINE_QUERY_TEMPLATES === 'strict') return unreferenced;

  console.warn(
    `${unreferenced.message} Set INLINE_QUERY_TEMPLATES=strict to deny the request.`,
  );
}

/**
@function referencesKey

@description
The method checks whether any string value of an object, its nested objects or arrays equals the key.

These are not references and are skipped:
- The key property, which identifies an object.
- An inline query template object (_type 'template'), eg. a query template requested as layer param, which getLayer resolves from the workspace templates.
- The layers of a locale, which are not composed for the user by getLocale without the layers param, as in the parseTemplates method of composeObj.

@param {*} obj The composed layer or locale.
@param {string} key The template key.
@param {WeakSet} [seen] Objects which have been checked.
@returns {boolean} Whether the obj references the key.
*/
function referencesKey(obj, key, seen = new WeakSet()) {
  if (typeof obj !== 'object' || obj === null || seen.has(obj)) return false;

  if (obj._type === 'template') return false;

  seen.add(obj);

  for (const [prop, val] of Object.entries(obj)) {
    if (prop === 'key' || prop === 'layers') continue;
    if (val === key) return true;
    if (referencesKey(val, key, seen)) return true;
  }

  return false;
}

/**
@function layerQuery
@async

@description
Queries which reference a layer must be checked against the layer JSON in the workspace.

Layer query templates must have a layer request property.

Layer queries have restricted viewport and filter params. These params can not be substituted in the database but must be replaced in the SQL query string.

Any query which references a layer and locale will be passed through the layer query method. The getLayer method will fail return an error if the locale is not defined as param or the layer is not a member of the locale.

The fields request param property may be provided as an array. The string should be replaced with the template property of a matching workspace template.

@param {req} req HTTP request.
@param {res} res HTTP response.
@property {object} req.params Request params.
@property {object} [params.filter] JSON filter which must be turned into a SQL filter string for substitution.
@property {array} params.SQL Substitute parameter for SQL query.
@property {string} [params.viewport] Viewport string to be split into an array to create a SQL viewport.
@property {object} [params.user] Requesting user.
@property {string} [params.layer_template] A layer can be loaded directly from a template not referenced in a locale.
*/
async function layerQuery(req, res) {
  if (req.params.layer_template) {
    req.params.layer = req.params.layer_template;
  }

  if (!req.params.layer) {
    // Reserved params will be deleted to prevent DDL injection.
    delete req.params.filter;
    delete req.params.viewport;
    return;
  }

  // The request params middleware may parse a layer param as boolean or array.
  // The layer must be a key string to be checked by the getLayer method.
  if (typeof req.params.layer !== 'string') {
    res
      .status(400)
      .setHeader('Content-Type', 'text/plain')
      .send('The layer param must be a layer key string.');
    return;
  }

  req.params.layer = await getLayer(req.params);

  // getLayer will return error on role restrictions.
  if (req.params.layer instanceof Error) {
    res
      .status(400)
      .setHeader('Content-Type', 'text/plain')
      .send(req.params.layer.message);
    return;
  }

  // Layer queries must have a qID param.
  req.params.qID ??= req.params.layer.qID;

  // Layer queries must have an srid param.
  req.params.srid ??= req.params.layer.srid;

  // Layer queries must have a geom param.
  req.params.geom ??= req.params.layer.geom;

  // Check whether table request param is referenced in layer.
  if (req.params.table) {
    const tables = new Set(templateTables(req.params.layer));

    if (!tables.has(req.params.table)) {
      res
        .status(403)
        .setHeader('Content-Type', 'text/plain')
        .send(`Access to ${req.params.table} table param forbidden.`);
      return;
    }
  }

  // The id must be assigned before any filter values are added to the SQL params.
  reserveId(req);

  // Defined in the layer a default filter cannot be altered by the request.
  // The workspace layer.filter.default may be a SQL string.
  const filterDefault = req.params.layer.filter?.default
    ? `AND ${sqlFilter(req.params.layer.filter.default, req, { allowSQLString: true })}`
    : '';

  // The current filter is defined in the request params.
  let filterCurrent = '';

  if (req.params.filter) {
    const filter = parseRequestFilter(req.params.filter, 'filter');

    if (filter instanceof Error) {
      res
        .status(400)
        .setHeader('Content-Type', 'text/plain')
        .send(filter.message);
      return;
    }

    filterCurrent = `AND ${sqlFilter(filter, req)}`;
  }

  // Create filter condition for SQL query.
  req.params.filter = `${filterDefault} ${filterCurrent}`;

  // Create viewport condition for SQL query.
  if (req.params.viewport) {
    // The viewport condition requires a geom and srid to be substituted in the query string.
    if (!req.params.geom || !req.params.srid) {
      res
        .status(400)
        .setHeader('Content-Type', 'text/plain')
        .send(
          `Viewport param requires geom and srid params on ${req.params.layer.key} layer.`,
        );
      return;
    }

    // The viewport is written into the SQL string. The bounds must be finite numbers and the srids must be integers.
    const viewport = req.params.viewport.split(',').map(Number);

    // The geom param may be provided by the request and is written into the SQL string.
    if (
      viewport.length !== 5 ||
      !viewport.slice(0, 4).every(Number.isFinite) ||
      !Number.isInteger(viewport[4]) ||
      !Number.isInteger(Number(req.params.srid)) ||
      !/^[A-Za-z0-9,"'._-\s]*$/.test(req.params.geom)
    ) {
      res
        .status(400)
        .setHeader('Content-Type', 'text/plain')
        .send(`Invalid viewport param on ${req.params.layer.key} layer.`);
      return;
    }

    req.params.viewport = `AND
      ST_Intersects(
        ST_Transform(
          ST_MakeEnvelope(
            ${viewport[0]},
            ${viewport[1]},
            ${viewport[2]},
            ${viewport[3]},
            ${viewport[4]}),
          ${Number(req.params.srid)}),
        ${req.params.geom})`;
  }

  checkFieldsParam(req, res);

  // The checkFieldsParam method will have sent an error response.
  if (res.finished) return;

  await infojMap(req, res);
}

/**
@function reserveId

@description
The id param is assigned as the first SQL param for a template with the reserve_id flag, eg. location_get. The id must be assigned before the filter values, so that $1 is the id in the query template and in the infoj expressions of the layer.

The flag is only supported for core templates, which have a render method in the workspace cache. It is ignored if set on a workspace template, whose source may not be loaded yet and which may not have a ${filter}. A workspace template which replaces location_get must reference the id as %{id}.

The id is normalized in the same way as an %{id} param. An error is added to the SQL params and returned by the getQueryFromTemplate method.

@param {req} req HTTP request.
@property {object} req.params The request params.
@property {string} [params.id] The location id.
@property {array} params.missing Missing params in req.params.
@property {array} params.SQL Substitute parameter for SQL query.
*/
function reserveId(req) {
  const template = req.params.workspace.templates[req.params.template];

  if (!template?.reserve_id || typeof template.render !== 'function') return;

  if (req.params.id === undefined) {
    req.params.missing.push('id');
    return;
  }

  try {
    req.params.SQL.push(normalizeValue(req, 'id', req.params.id));
  } catch (err) {
    req.params.SQL.push(err);
  }
}

/**
@function templateTables

@description
The methods call the internal getObjTables method to iterate through the [layer] template object argument and its nested propertiess. Any 'table' string properties and string values of a 'tables' object are pushed into tables array returned from the method.

@param {object} template [Layer] template object to parse for table strings.
@returns {Array} Array of table strings in layer template object.
*/
function templateTables(template) {
  const tables = [];

  getObjTables(template, tables);

  for (const table of tables) {
    const schema_table = table.split('.');
    if (schema_table.length === 2) tables.push(schema_table[1]);
  }

  return tables;

  function getObjTables(obj, tables) {
    if (typeof obj !== 'object') return;

    // Return early if object is null or empty
    if (obj === null) return;

    // Object must have keys to iterate on.
    if (obj instanceof Object && !Object.keys(obj)) return;

    Object.entries(obj).forEach(([key, value]) => {
      if (key === 'table' && typeof value === 'string') {
        tables.push(value);
        return;
      }

      if (
        key === 'tables' &&
        value instanceof Object &&
        Object.keys(value).length
      ) {
        Object.values(value).forEach(
          (table) => typeof table === 'string' && tables.push(table),
        );
        return;
      }

      // Recursively process each item if we find an array
      if (Array.isArray(value)) {
        value.forEach((item) => getObjTables(item, tables));
        return;
      }

      // Recursively process nested objects
      if (value instanceof Object) {
        getObjTables(value, tables);
      }
    });
  }
}

/**
@function checkFieldsParam
@async

@description
Layer queries should restrict the fields provided as param to query templates.

The method will call the recursive fieldsValueSet method to parse the layer object for any values referenced as properties with the 'field' key.

Field values may not be referenced in the layer object from role restricted templates.

The method will return an Error if the fields request param contains a string value which is not referenced in a field prooperty in the layer object.

@param {req} req HTTP request.
@param {res} res HTTP response.
@property {object} req.params The request object params.
@property {string} [params.fields] The request layer object [from template].
@property {object} params.layer The request layer object [from template].
@returns {Error} An error will be returned if the check fails.
*/
async function checkFieldsParam(req, res) {
  if (!req.params.fields) return;

  const layerFields = new Set();

  fieldsValueSet(req.params.layer, layerFields);

  // Technical debt: The cluster label should be added as a field in the layer template to prevent direct reference here.
  if (req.params.layer.cluster?.label) {
    layerFields.add(req.params.layer.cluster.label);
  }

  req.params.fieldsMap = new Map();

  for (const field of req.params.fields.split(',')) {
    if (!layerFields.has(field)) {
      const err = new Error(
        `${field} field not accessible on ${req.params.layer.key} layer`,
      );
      console.error(err);
      res.status(400).setHeader('Content-Type', 'text/plain').send(err.message);
      return;
    }

    let value = field;

    if (Object.hasOwn(req.params.workspace.templates, field)) {
      const fieldTemplate = await getTemplate(field);

      value = fieldTemplate.field || field;
    }

    req.params.fieldsMap.set(field, value);
  }
}

/**
@function fieldsValueSet

@description
The recursive method parses all properties in an object and calls itself if the property value is an object.

String values of properties with the key 'field' and values of properties with the key 'fields' which are arrays of strings are added to the set provided as an argument to the method.

@param {object} obj Object to parse for property values.
@param {set} set The set to which the property values should be added.
*/
function fieldsValueSet(obj, set) {
  if (typeof obj !== 'object') return;

  // Return early if object is null or empty
  if (obj === null) return;

  // Object must have keys to iterate on.
  if (obj instanceof Object && !Object.keys(obj)) return;

  for (const [key, value] of Object.entries(obj)) {
    if (key === 'field' && typeof value === 'string') {
      set.add(value);
      continue;
    }

    if (key === 'fields' && Array.isArray(value)) {
      value.forEach((item) => set.add(item));
      continue;
    }

    // Recursively process each item if we find an array
    if (Array.isArray(value)) {
      value.forEach((item) => fieldsValueSet(item, set));
      continue;
    }

    // Recursively process nested objects
    if (value instanceof Object) {
      fieldsValueSet(value, set);
    }
  }
}

/**
@function infojMap
@async

@description
The method assigns the infojMap object property to the request params for layer requests.

The method iterates over the layer.infoj entries and only assigns entry fields valid for a location_get request.

A lookup of template [SQL] strings is attempted only if the template is defined in the entry object.

@param {req} req HTTP request.
@param {res} res HTTP response.
@property {object} req.params The request params.
@property {object} params.layer The layer object assigned by the layerQuery
*/
async function infojMap(req, res) {
  if (!req.params.layer.infoj) return;

  for (const entry of req.params.layer.infoj) {
    // An entry must have a field, and not a query.
    if (!entry.field || entry.query) continue;

    // Only entries with fields included in the fieldsMap should be added if a fieldsMap has been provided.
    if (req.params.fieldsMap && !req.params.fieldsMap?.has(entry.field))
      continue;

    // The fieldfx has precendence over templates.
    if (entry.fieldfx) {
      req.params.infojMap.set(entry.field, entry.fieldfx);
      continue;
    }

    let value = entry.field;

    // Check for workspace.template matching the entry.field.
    if (
      entry.template &&
      Object.hasOwn(req.params.workspace.templates, entry.field)
    ) {
      const fieldTemplate = await getTemplate(entry.field);

      // Core templates should not be included in the infojMap.
      if (fieldTemplate._type === 'core') {
        req.params.infojMap.set(entry.field, value);
        continue;
      }

      value = fieldTemplate.template || '';
    }

    req.params.infojMap.set(entry.field, value);
  }
}

/**
@function parseRequestFilter

@description
The method parses a filter or sqlFilter request param as JSON.

A request filter must be a filter object or an array of filter objects. Any other value, eg. a JSON string which would be returned as a raw SQL condition by the sqlFilter module, will return an error.

@param {string} param The request param value.
@param {string} key The request param key for the error message.
@returns {Object|Array|Error} The parsed filter or an error.
*/
function parseRequestFilter(param, key) {
  let filter;

  try {
    filter = JSON.parse(param);
  } catch {
    return new Error(`The ${key} param must be valid JSON.`);
  }

  const isFilterObject = (obj) =>
    obj !== null && typeof obj === 'object' && !Array.isArray(obj);

  if (
    isFilterObject(filter) ||
    (Array.isArray(filter) && filter.every(isFilterObject))
  ) {
    return filter;
  }

  return new Error(
    `The ${key} param must be a filter object or an array of filter objects.`,
  );
}

/**
@function getQueryFromTemplate

@description
The template.render method will be called to return a query string.

An error will be returned if the template object does not have a template string.

Varibles must be replaced or substituted in query string to prevent SQL injections.

Parameter to be replaced in the SQL query string must be checked to only contain whitelisted character to prevent SQL injection.

Any variables to be replaced on query execution in the database must be replaced with indices in the query string. eg. $1, $2, ...

The substitute values are stored in the ordered params.SQL[] array.

An error will be returned if the substitution fails.

@param {req} req HTTP request.
@param {object} template Request template.
@property {object} [req.body] Post request body.
@property {object} req.params Request params.
@property {object} [params.filter] JSON filter which must be turned into a SQL filter string for substitution.
@property {array} params.SQL Substitute parameter for SQL query.
@property {string} [params.sqlFilter] A string which must be parsed as JSON to create a SQL filter string.
@property {function} [template.render] Method to render template string.
@property {string} template.template SQL template string.
@returns {string} A PostgreSQL query string.
*/
function getQueryFromTemplate(req, template) {
  try {
    if (typeof template.render === 'function') {
      // Render template string from template.render() function.
      template.template = template.render(req.params);
    }

    // The template object must have a [SQL] template string.
    if (typeof template.template !== 'string') {
      return new Error('Unable to parse template string.');
    }

    if (req.params.sqlFilter && req.params.filter == null) {
      // The sqlFilter must not override the filter set by the layer query.
      const filter = parseRequestFilter(req.params.sqlFilter, 'sqlFilter');

      if (filter instanceof Error) throw filter;

      req.params.filter = `AND ${sqlFilter(filter, req)}`;
    }

    // Returns -1 if ${filter} not found in template
    if (template.template.search(/\${filter}/) < 0) {
      // Ensure that the $n substitute params match the SQL length on layer queries without a ${filter}
      delete req.params.filter;
      //We remove the SQL params because there is no filter at this stage so we don't have any values to substitute.
      //If there are any other substitues they get added after.
      req.params.SQL.length = 0;
    }

    // Replace ${param} with string
    let query_template = template.template.replace(
      /\${(.{0,99}?)}/g,
      (matched) => replaceStringParams(req, matched),
    );

    // Replace %{param} with placeholder, eg. $1, $2
    query_template = query_template.replace(/%{(.{0,99}?)}/g, (matched) =>
      replaceValueParams(req, matched),
    );

    if (req.params.missing.length > 0) {
      throw new Error(
        `${template.key} has missing params: ${req.params.missing}`,
      );
    }

    // Check whether params.SQL contains an error.
    if (req.params.SQL.some((param) => param instanceof Error)) {
      const paramsArray = req.params.SQL.map((param) =>
        param instanceof Error ? param.message : param,
      );
      paramsArray.unshift('Parameter validation failed.');
      throw new Error(paramsArray);
    }

    return query_template;
  } catch (err) {
    return err;
  }
}

/**
@function replaceStringParams

@description
The method receives a variable matched from a regex /\${(.{0,99}?)}/g which should be replaced with a request params string.

Table and column names cannot be provided a values to be substituted in the database. To protect from SQL injections these variables may only contain whitelisted characters /^[A-Za-z0-9,"'._-\s]*$/.

Optional params such as [SQL] filter, and viewports may contain any character and will be replaced with an empty string if not provided in the req.params{}.

@param {req} req HTTP request.
@param {string} matched ${variable} to replace in template.
@property {object} req.params Request params.
@property {array} params.missing Missing params in req.params.
@property {set} params.optional Optional params for query template [eg filter, viewport].
@returns {string} The string to replace the matched variable with.
*/
function replaceStringParams(req, matched) {
  // Remove template brackets from matched param.
  const param = matched.replace(/\${|}/g, '');

  // Optional parameter should be replaced with empty string if not in request params.
  const change = req.params.optional.has(param)
    ? req.params[param] || ''
    : req.params[param];

  if (change === undefined) {
    req.params.missing.push(param);
    return;
  }

  if (req.params.optional.has(param)) {
    // Optional params eg filter and viewport may contain whitelisted characters.
    return change;
  }

  // Change value may only contain a limited set of whitelisted characters.
  if (!/^[A-Za-z0-9,"'._-\s]*$/.test(change)) {
    throw new Error(`Substitute \${${param}} value rejected: ${change}`);
  }

  return change;
}

/**
@function replaceValueParams

@description
The method receives a variable matched from a regex /%{(.{0,99}?)}/g which should be substituted in the database to protect from SQL injections.

Optional params such as [SQL] filter, and viewports may contain any character and will be replaced with an empty string if not provided in the req.params{}.

Variable substitution works with sequential placeholders. Values from the req.params or req.body will be added to the params.SQL[] array and replaced with a $n placeholder in the query_template string where n is the index of value in the params.SQL[] array.

@param {req} req HTTP request.
@param {string} matched %{variable} to be substituted in database.
@property {object} req.params Request params.
@property {array} params.SQL Array of values to be substituted in the database.
@property {array} params.missing Missing params in req.params.
@property {set} params.optional Optional params for query template [eg filter, viewport].
@returns {string} The string to replace the matched variable with.
*/
function replaceValueParams(req, matched) {
  // Remove template brackets from matched param.
  const param = matched.replace(/%{|}/g, '');

  let val = req.params.optional.has(param)
    ? req.params[param] || ''
    : req.params[param];

  if (param.startsWith('body.')) {
    val = req.params.body[param.replace('body.', '')];
  }

  if (val === undefined) {
    req.params.missing.push(param);
  }

  // Push value from request params object into params array.
  req.params.SQL.push(normalizeValue(req, param, val));

  return `$${Array.from(req.params.SQL).length}`;
}

/**
@function normalizeValue

@description
The method prepares a request param value to be substituted in the database. The wildcard character is replaced with %, and a JSON array or object string is parsed.

The method throws if a wildcard param is provided for a value which is not a string.

@param {req} req HTTP request.
@param {string} param The param key.
@param {*} val The param value.
@property {object} req.params Request params.
@property {string} [params.wildcard] Character to be replaced with %.
@returns {*} The value to be substituted.
*/
function normalizeValue(req, param, val) {
  if (req.params.wildcard) {
    val = val.replaceAll(req.params.wildcard, '%');
  }

  try {
    if (param !== 'body' && /^[[{].*[\]}]$/.test(val)) {
      // Parse val as JSON if param is not 'body' and the [string] value begins and ends with either [] or {}.
      val = JSON.parse(val);
    }
  } catch (err) {
    console.error(err);
  }

  return val;
}

/**
@function sendRows

@description
The method formats the rows returned from a SQL query and sends the formated rows through the HTTP response object.

@param {res} res HTTP response.
@param {object} template Request template.
@param {array} rows The response from a SQL query.
@property {boolean} [template.value_only] Return a single value from one row.
@property {boolean} [template.reduce] Reduce query response to a values array.
*/
function sendRows(res, template, rows) {
  if (rows instanceof Error) {
    res
      .status(500)
      .setHeader('Content-Type', 'text/plain')
      .send('Failed to query PostGIS table.');
    return;
  }

  // The rows array must have a length with some row not being empty.
  if (!rows?.length) {
    res
      .status(202)
      .setHeader('Content-Type', 'text/plain')
      .send('No rows returned from table.');
    return;
  }

  // Some row [object] must have a value which is not null.
  if (
    !rows.some(
      (row) =>
        typeof row === 'object' &&
        Object.values(row).some((val) => val !== null),
    )
  ) {
    res
      .status(202)
      .setHeader('Content-Type', 'text/plain')
      .send('No rows returned from table.');
    return;
  }

  if (template.reduce) {
    // Reduce row values to an values array.
    res.send(rows.map((row) => Object.values(row)));
    return;
  }

  if (template.value_only) {
    const value = Object.values(rows[0])[0];

    // Numeric values may not be returned with the res.send() method.
    if (typeof value === 'number') {
      res.send(value.toString());
      return;
    }

    res.send(value);
    return;
  }

  // Send the infoj object with values back to the client.
  res.send((rows.length === 1 && rows[0]) || rows);
}
