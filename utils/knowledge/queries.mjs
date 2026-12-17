/**
## /utils/knowledge/queries

Request the queries of a composed locale as a user, offline, with the XYZ
API's own query handler.

The queries are those MAPP requests for the locale: the data of each layer,
its locations, the hover, every object with a query key, eg. an infoj entry or
a dataview, and the gazetteer. MAPP's own queryParams and paramString methods
create the request. Values which only the browser knows, eg. the viewport or
the id of a location, are sample values.

The query handler composes the layer and the query template for the user, and
checks the access, the params and the dbs connection, and builds the SQL. The
connections are replaced by one which returns no rows, so nothing is sent to
a database. Deployment modules are not imported; their SQL is not built.

@requires /query
@requires /middleware/validateRequestParams
@requires /utils/dbs
@requires /utils/knowledge/compose
@requires module:/utils/queryParams
@requires module:/utils/paramString

@module /utils/knowledge/queries
*/
import { createHash } from 'node:crypto';
import paramString from '../../apps/mapp/lib/utils/paramString.mjs';
import queryParams from '../../apps/mapp/lib/utils/queryParams.mjs';
import { OFFLINE, stubModules } from './compose.mjs';

/** The layer formats whose data MAPP requests with a query. */
const QUERIED = new Set(['cluster', 'geojson', 'mvt', 'vector', 'wkt']);

/** Keys which hold no queries of the locale or layer itself. */
const SKIPPED = new Set(['gazetteer', 'layer', 'layers', 'queryparams']);

/** Values which MAPP reads from the map, the location and the user. */
const SAMPLE = {
  bounds: { west: -1, south: -1, east: 1, north: 1 },
  center: [0, 0],
  email: 'user@example.invalid',
  id: '1',
  term: 'a',
  zoom: 10,
};

/** The value of a tables or geoms object at the sample zoom, or its first. */
const atZoom = (values) =>
  values?.[SAMPLE.zoom] ?? Object.values(values ?? {}).find(Boolean);

/** A composed layer with the methods and mapview which queryParams reads. */
function mappLayer(layer, locale) {
  const view = {
    getCenter: () => SAMPLE.center,
    getZoom: () => SAMPLE.zoom,
  };
  return {
    ...layer,
    geomCurrent: () => (layer.geoms ? atZoom(layer.geoms) : layer.geom),
    mapview: {
      Map: { getView: () => view },
      getBounds: () => SAMPLE.bounds,
      locale: { key: locale },
      srid: '3857',
    },
    tableCurrent: () => layer.table || atZoom(layer.tables),
  };
}

/** The params of an object with a query, as MAPP's queryParams returns them. */
function objectParams(obj) {
  const { mapp, ol } = globalThis;
  globalThis.mapp = { user: { email: SAMPLE.email } };
  globalThis.ol = { proj: { transform: (coordinates) => coordinates } };
  try {
    return queryParams({ ...obj });
  } finally {
    Object.assign(globalThis, { mapp, ol });
  }
}

/** The params of a layer, with those MAPP sets for a database cluster. */
function layerParams({ cluster, params, srid }) {
  if (
    typeof cluster?.resolution !== 'number' ||
    cluster.distance ||
    srid === '4326'
  )
    return params ?? {};
  return {
    template: cluster.hexgrid ? 'cluster_hex' : 'cluster',
    ...params,
    resolution: cluster.resolution,
    viewport: true,
  };
}

/** The data and location queries of a layer. */
function layerRequests(layer, locale) {
  const table = layer.tableCurrent();
  // MAPP requests no data for a layer with features or without a table.
  if (!QUERIED.has(layer.format) || layer.features || !table) return [];
  const { template, ...params } = layerParams(layer);
  const base = { layer: layer.key, locale, table };
  const requests = [
    {
      keys: ['format'],
      params: {
        ...base,
        geom: layer.geomCurrent(),
        srid: layer.srid,
        template: template || layer.format,
        x: 0,
        y: 0,
        z: SAMPLE.zoom,
        ...params,
        viewport: params.viewport && [
          ...Object.values(SAMPLE.bounds),
          layer.srid,
        ],
      },
    },
  ];
  if (Array.isArray(layer.infoj))
    requests.push({
      keys: ['infoj'],
      params: {
        ...base,
        id: SAMPLE.id,
        layer_template: params.layer_template,
        template: 'location_get',
      },
    });
  return requests;
}

/** The params of the hover query, see /layer/featureHover. */
const hoverParams = (hover, layer, locale) => ({
  field: hover.field,
  geom: layer.geom,
  id: SAMPLE.id,
  layer: layer.key,
  layer_template: layer.params?.layer_template,
  locale,
  qID: layer.qID,
  table: layer.tableCurrent(),
  template: hover.query || 'infotip',
  ...layer.queryparams,
});

/** The params of the options query of an edit entry, see ui/locations/entries/text. */
const optionsParams = (entry, layer, locale) => ({
  field: entry.json_field || entry.jsonb_field || entry.field,
  id: SAMPLE.id,
  key: entry.jsonb_key || entry.json_key,
  layer: layer.key,
  locale,
  table: layer.tableCurrent(),
  template: entry.edit.query,
});

/** The params of the query for the range of a filter, see ui/layers/filters. */
const minmaxParams = (filter, layer) =>
  objectParams({
    layer,
    queryparams: {
      field: filter.field,
      geom: true,
      srid: layer.srid,
      table: layer.tableCurrent(),
      template: filter.minmax_query,
    },
    viewport: layer.filter?.viewport,
  });

/**
The queries which the objects of a layer or locale name, at any depth. An
object in the infoj has a location, any other only the layer, if any.
*/
function objectRequests(root, layer, locale) {
  const requests = [];
  const add = (keys, params, host) => requests.push({ keys, params, host });
  const named = (obj, keys) => {
    const key = keys.at(-1);
    if (layer && (key === 'hover' || keys.at(-2) === 'hovers'))
      return add([...keys, 'query'], hoverParams(obj, layer, locale));
    const location = keys[0] === 'infoj' && { id: SAMPLE.id, layer, locale };
    add(
      [...keys, 'query'],
      objectParams({
        ...obj,
        ...(location ? { location } : { layer }),
        queryparams: { ...(layer ? {} : { locale }), ...obj.queryparams },
      }),
      obj.host,
    );
  };
  /** Add the query of an object which has one. */
  const own = (value, keys, parent) => {
    const key = layer && keys.at(-1);
    if (key === 'edit' && parent?.field) {
      if (value.query)
        add([...keys, 'query'], optionsParams(parent, layer, locale));
    } else if (typeof value.query === 'string' && value.query)
      named(value, keys);
    // A hover without a query requests the infotip.
    else if (key === 'hover' && value.display && value.field)
      add(keys, hoverParams(value, layer, locale));
    if (layer && typeof value.minmax_query === 'string')
      add(
        [...keys, 'minmax_query'],
        minmaxParams({ field: parent?.field, ...value }, layer),
      );
  };
  const visit = (value, keys, parent) => {
    if (value === null || typeof value !== 'object') return;
    if (Array.isArray(value)) {
      value.forEach((item, index) => visit(item, [...keys, index], parent));
      return;
    }
    own(value, keys, parent);
    for (const [key, child] of Object.entries(value))
      if (!SKIPPED.has(key)) visit(child, [...keys, key], value);
  };
  visit(root, []);
  return requests;
}

/** The searches of a gazetteer, see /utils/gazetteer. */
function gazetteerRequests({ gazetteer }, layers, locale) {
  if (!gazetteer) return [];
  const { datasets, ...base } = gazetteer;
  const searches = [];
  if (!base.provider && base.qterm)
    searches.push({ keys: ['gazetteer'], search: base });
  if (Array.isArray(datasets))
    datasets.forEach((dataset, index) =>
      searches.push({
        keys: ['gazetteer', 'datasets', index],
        search: { ...base, ...dataset },
      }),
    );
  return searches.flatMap(({ keys, search }) => {
    const layer = layers.find(({ key }) => key === search.layer);
    const table = search.table || layer?.table;
    // MAPP skips a search without its layer, which a role may not get.
    if (!layer || !table) return [];
    return {
      keys,
      params: {
        label: search.label || search.qterm,
        layer: layer.key,
        limit: search.limit || 10,
        locale,
        qID: layer.qID,
        qterm: search.qterm,
        table,
        template: search.query || 'gaz_query',
        term: `${search.leading_wildcard ? '*' : ''}${SAMPLE.term}*`,
        wildcard: '*',
      },
    };
  });
}

/**
@function localeRequests

@description
The queries which MAPP requests for a composed locale.

@param {Object} item A composed locale { key, locale, layers } of composeWorkspace.
@returns {Array<Object>} { def, layer, keys, params, host } where def is layer
or locale, layer the composed layer of a layer query, and keys the place of the
query in it, eg. ['dataviews', 'count', 'query'].
*/
export function localeRequests({ key, locale, layers }) {
  return [
    ...[
      ...objectRequests(locale, undefined, key),
      ...gazetteerRequests(locale, layers, key),
    ].map((request) => ({ def: 'locale', ...request })),
    ...layers.flatMap((layer) => {
      const decorated = mappLayer(layer, key);
      return [
        ...layerRequests(decorated, key),
        ...objectRequests(layer, decorated, key),
      ].map((request) => ({ def: 'layer', layer, ...request }));
    }),
  ];
}

/** The names of the DBS_* connections of an environment; their values are not read. */
export const connectionNames = (env = {}) =>
  Object.keys(env)
    .filter((key) => key.startsWith('DBS_'))
    .map((key) => key.slice('DBS_'.length));

/** The query handler and the modules it shares, once an environment is set. */
let xyz;
async function queryModules() {
  xyz ??= {
    composeObj: (await import('../../apps/xyz/mod/workspace/composeObj.js'))
      .default,
    connections: (await import('../../apps/xyz/mod/utils/dbs.js')).default,
    query: (await import('../../apps/xyz/mod/query.js')).default,
    validateParams: (
      await import('../../apps/xyz/mod/middleware/validateRequestParams.js')
    ).default,
    workspaceCache: (await import('../../apps/xyz/mod/workspace/cache.js'))
      .default,
  };
  return xyz;
}

/** A response which keeps its status and text, as the handler sets them. */
function response() {
  const res = { finished: false, locals: {}, statusCode: 200 };
  res.status = (code) => {
    res.statusCode = code;
    return res;
  };
  res.setHeader = () => res;
  res.send = (text) => {
    res.text = text;
    res.finished = true;
    return res;
  };
  return res;
}

const ok = { status: 'passed', message: null };
const failed = (message) => ({ status: 'failed', message });
const untested = (message) => ({ status: 'untested', message });

/** Why a query is not requested: the check has no values to write or to post. */
function untestable({ authorize, template }) {
  if (authorize) return 'writes to the database';
  return /%\{body[.}]/.test(template) ? 'needs a request body' : null;
}

/** The result of a response of the query handler. */
function result({ statusCode, text }, template, dbs) {
  if (statusCode < 400)
    return template?.module ? untested('module, its SQL is not built') : ok;
  const missing = / has missing params: (.*)$/.exec(text)?.[1];
  // A plugin or an interaction may set a param which the workspace does not.
  if (missing)
    return untested(
      `needs params: ${[...new Set(missing.split(','))].join(', ')}`,
    );
  if (text.startsWith(OFFLINE)) return untested('remote source');
  if (text.startsWith('Failed to validate database connection'))
    return failed(dbs ? `no DBS_${dbs} key for dbs ${dbs}` : 'no dbs is set');
  return failed(text);
}

/** The request of a query as Express and the params middleware pass it on. */
function handlerRequest(validateParams, params, res) {
  const req = { params: {}, query: {} };
  for (const [key, value] of new URLSearchParams(paramString(params)))
    req.query[key] = value;
  validateParams(req, res, () => {});
  return req;
}

/** The core template with a key, which no role restricts. */
const coreTemplate = ({ templates }, key) =>
  Object.hasOwn(templates, key) && templates[key]._type === 'core'
    ? templates[key]
    : null;

const hash = (value) =>
  createHash('sha1').update(JSON.stringify(value)).digest('base64');

/** Run the query handler with connections to databases without rows. */
async function handle({ connections, query }, names, req, res) {
  for (const name of names) connections[name] = async () => [];
  try {
    await query(req, res);
  } finally {
    for (const name of names) delete connections[name];
  }
}

/**
@function queryRunner

@description
Run the queries of composed locales for their users. It must run within
composeWorkspace, whose offline environment the query handler reads.

Many users get the same layer, and many locales contain it. A query is
requested once for the same composed layer, params and query template, as
only these decide the response.

@param {Array<string>} names The DBS_* connections. Without any, each dbs a
query names is taken to exist.
@returns {Function} Async (item, label, user) which returns the results of the
locale's queries: { def, layer, keys, template, status, message } where status
is passed, failed or untested.
*/
export function queryRunner(names) {
  const results = new Map();

  async function request(item, user, scope, { layer, params, host }) {
    if (host) return untested('requested from another host');
    const modules = await queryModules();
    const res = response();
    const req = handlerRequest(modules.validateParams, params, res);
    if (res.finished) return failed(res.text);

    const workspace = await modules.workspaceCache();
    const key = req._params.template;
    const core = coreTemplate(workspace, key);
    const template =
      core ?? (await modules.composeObj({ template: key }, user));
    const reason = untestable(template);
    if (reason) return untested(reason);

    const id = hash([
      scope(params.layer === layer?.key && layer),
      { ...req._params, locale: null },
      core ? null : template instanceof Error ? template.message : template,
    ]);
    if (!results.has(id)) {
      const queried = item.layers.find((other) => other.key === params.layer);
      const dbs = template.dbs || queried?.dbs || workspace.dbs;
      req.params.user = user;
      await handle(modules, names.length ? names : [dbs], req, res);
      results.set(id, result(res, template, dbs));
    }
    return results.get(id);
  }

  return (item, label, user) =>
    stubModules(async () => {
      const hashes = new Map(item.layers.map((layer) => [layer, hash(layer)]));
      // Another layer, or none, is composed for the user by the handler.
      const scope = (layer) => hashes.get(layer) ?? [item.key, label];
      const found = [];
      for (const entry of localeRequests(item)) {
        const { def, layer, keys, params } = entry;
        found.push({
          def,
          layer: layer?.key,
          keys,
          template: params.template,
          ...(await request(item, user, scope, entry)),
        });
      }
      return found;
    });
}
