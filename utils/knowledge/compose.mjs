/**
## /utils/knowledge/compose

Compose a file workspace offline with the XYZ API's own workspace methods,
and validate the composed locales and layers against the strict schema.

The schemas check a workspace before composition: a layer whose template
names no template, or an incomplete template, passes, and template contents
are open, since a template may be a fragment of any kind. After composition
every layer is checked with all requirements of the strict schema, as MAPP
receives it, and its keys against their x-xyz-formats. Composition runs as an
admin user (roles: true), so the role objects of every role are merged.

Composition is offline: fetch rejects while it runs, so a remote source, eg.
an https: template or a SIGN_* or cloudfront: source, is not requested and
is reported as an err entry. The XYZ API imports a module template from a data:
URL when an object merges it or a query requests it; such an import also
rejects, so no code of the workspace runs.

The XYZ modules read the workspace from xyzEnv.WORKSPACE and file sources
relative to xyzEnv.XYZ_CWD. Each composition runs with an xyzEnv of only
these keys and the SRC_* and LEGACY_ROLES keys it is given, not the caller's,
so a developer's CUSTOM_TEMPLATES or SIGN_* keys are not loaded. LEGACY_ROLES
changes which scopes a user's roles grant. A SRC_* key maps the
${NAME} of a deployment source, eg. ${TEMPLATES}, to a local checkout with a
file: path relative to XYZ_CWD. The environment and fetch are restored
afterwards; compositions run one at a time.

A composition can also compose the workspace for other users, eg. without
or with some roles, which getLocale and getLayer gate as the XYZ API does.

@requires /workspace/cache
@requires /workspace/getLocale
@requires /workspace/getLayer
@requires /workspace/scopes
@requires /provider/getSrc
@requires /utils/knowledge/examples
@requires /utils/knowledge/schema

@module /utils/knowledge/compose
*/
import { existsSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { relative, resolve, sep } from 'node:path';
import { GENERATED, writeExamples } from './examples.mjs';
import { validateWorkspace } from './schema.mjs';

/**
The XYZ workspace methods. They read xyzEnv when they load, so they are
imported once the environment of the first composition is set.
*/
let xyz;
async function xyzModules() {
  xyz ??= {
    cacheSources: (await import('../../apps/xyz/mod/provider/getSrc.js'))
      .cacheSources,
    getLayer: (await import('../../apps/xyz/mod/workspace/getLayer.js'))
      .default,
    getLocale: (await import('../../apps/xyz/mod/workspace/getLocale.js'))
      .default,
    scopesArray: (await import('../../apps/xyz/mod/workspace/scopes.js'))
      .scopesArray,
    workspaceCache: (await import('../../apps/xyz/mod/workspace/cache.js'))
      .default,
  };
  return xyz;
}

/** Keys which composition adds to a locale or layer for the XYZ API itself. */
export const COMPOSED_KEYS = [
  '_type',
  'err',
  'key',
  'keys',
  'parentRoles',
  // The source of a locale or layer which is a template.
  'src',
  'warn',
];

/** The admin user of an offline composition, which merges every role. */
export const ADMIN = { roles: true };

/** The SRC_* and LEGACY_ROLES keys of an environment, the only ones a composition takes. */
export const compositionKeys = (env = {}) =>
  Object.fromEntries(
    Object.entries(env).filter(([key]) =>
      /^(SRC_[A-Za-z0-9_]+|LEGACY_ROLES)$/.test(key),
    ),
  );

/** The start of the error for a source which is not fetched. */
export const OFFLINE = 'remote source not fetched offline';

/** The fetch of an offline composition, which requests no remote source. */
export async function offlineFetch(url) {
  throw new Error(`${OFFLINE}: ${url}`);
}

/** The module which replaces each module template while modules are stubbed. */
const STUB = "data:text/javascript,export default () => ''";

let stubbed = false;

/**
@function stubModules
@async

@description
Replace each imported module template with one which renders an empty string
while a method runs, so the access to a module query template is checked
without running its code.

@param {Function} run The async method.
@returns {Promise<*>} The result of the method.
*/
export async function stubModules(run) {
  stubbed = true;
  try {
    return await run();
  } finally {
    stubbed = false;
  }
}

/** Resolve a module import, but reject or stub a data: URL, the import of a module template. */
function offlineResolve(specifier, context, nextResolve) {
  if (stubbed && specifier.startsWith('data:'))
    return nextResolve(STUB, context);
  if (specifier.startsWith('data:'))
    throw new Error(
      'module template not imported: it is only supported as a query template',
    );
  return nextResolve(specifier, context);
}

/**
Run a composition with the XYZ environment of a workspace file, and only
that, offline. The XYZ modules log a source which fails to load; the
composition reports it as an err entry, so the console is quiet meanwhile.
*/
async function withWorkspace(file, cwd, compose, env) {
  const previous = globalThis.xyzEnv;
  const { fetch } = globalThis;
  const { error, log } = console;
  console.error = console.log = () => {};
  globalThis.fetch = offlineFetch;
  const hooks = registerHooks({ resolve: offlineResolve });
  globalThis.xyzEnv = {
    ...compositionKeys(env),
    // The file provider takes a path relative to XYZ_CWD.
    WORKSPACE: `file:./${relative(cwd, resolve(cwd, file)).split(sep).join('/')}`,
    // The workspace is cached once per composition, as a server caches it,
    // so the template scopes are recorded on the workspace which is read.
    WORKSPACE_AGE: Number.MAX_SAFE_INTEGER,
    XYZ_CWD: cwd,
  };
  try {
    return await compose();
  } finally {
    globalThis.xyzEnv = previous;
    globalThis.fetch = fetch;
    hooks.deregister();
    Object.assign(console, { error, log });
  }
}

/**
@function composeLocale
@async

@description
Compose a locale and each of its layers for a user, as the workspace API's
getLocale with layers does, but keep the error of a layer which fails to
compose. A locale which the user may not access has only its error.

@param {Array<string>} keys The locale key, and the keys of its parents.
@param {Object} [user] The requesting user; undefined is anonymous.
@returns {Promise<Object>} { key, locale, layers, missing } or { key, error }.
*/
async function composeLocale(keys, user) {
  const { getLayer, getLocale } = await xyzModules();
  const key = keys.join(',');
  const locale = await getLocale({ locale: [...keys], user });
  if (locale instanceof Error) return { key, error: locale.message };
  const layers = [];
  const missing = [];
  for (const layerKey of Object.keys(locale.layers ?? {})) {
    const layer = await getLayer({ layer: layerKey, user }, locale);
    if (layer instanceof Error)
      missing.push({ key: layerKey, error: layer.message });
    else layers.push(layer);
  }
  return { key, locale, layers, missing };
}

/**
@function visitLocale
@async

@description
Compose a locale for each user, then its nested locales for the users who get
the locale, as the XYZ API returns no nested locales of a locale a user may
not access. Each composition is passed to the visitor and not kept, as the
layers of a large deployment do not fit in memory for every locale and user.

@param {Array<string>} keys The locale key, and the keys of its parents.
@param {Array<Array>} users The users as [label, user].
@param {Function} visit Called with each composed locale, the user's label and
the user; it may be async.
*/
async function visitLocale(keys, users, visit) {
  const nested = new Map();
  for (const [label, user] of users) {
    const item = await composeLocale(keys, user);
    await visit(item, label, user);
    const locales = item.locale?.locales;
    for (const key of Array.isArray(locales) ? new Set(locales) : [])
      nested.set(key, [...(nested.get(key) ?? []), [label, user]]);
  }
  for (const [key, nestedUsers] of nested)
    await visitLocale([...keys, key], nestedUsers, visit);
}

/**
@function composeWorkspace
@async

@description
Compose a file workspace offline as an admin, which merges the role objects
of every role, and then for other users. The template scopes are recorded by
the admin composition, so the users may depend on them. The compositions are
visited, not returned: first each locale for the admin, then each locale for
every user in their order, before the next locale.

@param {Object} params
@property {string} params.file The workspace file, relative to cwd or absolute.
@property {string} params.cwd The directory file: sources resolve from, the XYZ_CWD.
@property {Object} [params.env] Environment keys; only SRC_* and LEGACY_ROLES are used.
@property {Function} [params.users] Returns the users by label for the template
scopes, eg. { europe: { roles: ['*', 'europe'] } }.
@property {Function} params.visitAdmin Called with each locale of the admin:
{ key, locale, layers, missing } where missing lists the layers which failed
with their error, or { key, error }.
@property {Function} [params.visitUser] Called with each locale of a user, the
label of the user, and the user. It may be async, and runs offline too.
@returns {Promise<Object>} { err, scopes } where err lists the sources which
could not be loaded, and scopes the template scopes.
*/
export function composeWorkspace({
  file,
  cwd,
  env,
  users,
  visitAdmin,
  visitUser,
}) {
  return withWorkspace(
    file,
    cwd,
    async () => {
      const { cacheSources, scopesArray, workspaceCache } = await xyzModules();
      const workspace = await workspaceCache(true);
      if (workspace.error) return { err: [workspace.message], scopes: [] };
      const err = await cacheSources(workspace);
      const keys = Object.keys(workspace.locales);
      for (const key of keys)
        await visitLocale([key], [['admin', ADMIN]], visitAdmin);
      const scopes = scopesArray(workspace.scopes);
      if (users) {
        const entries = Object.entries(users(scopes));
        for (const key of keys) await visitLocale([key], entries, visitUser);
      }
      return { err, scopes };
    },
    env,
  );
}

/**
@function composeFile
@async

@description
Compose a file workspace offline as an admin, and keep every composed locale.
Use composeWorkspace for a large deployment.

@param {string} file The workspace file, relative to cwd or absolute.
@param {string} cwd The directory file: sources resolve from, the XYZ_CWD.
@returns {Promise<Object>} { locales, err, scopes }, see composeWorkspace.
*/
export async function composeFile(file, cwd) {
  const locales = [];
  const { err, scopes } = await composeWorkspace({
    file,
    cwd,
    visitAdmin: (item) => locales.push(item),
  });
  return { locales, err, scopes };
}

/** A composed locale or layer without the keys composition adds. */
export function stripComposed(obj) {
  const result = { ...obj };
  for (const key of COMPOSED_KEYS) delete result[key];
  return result;
}

/** The err and warn entries of a composed object and its nested objects. */
function entries(obj, name, found = new Set()) {
  if (obj === null || typeof obj !== 'object') return found;
  for (const [key, value] of Object.entries(obj)) {
    if (key === name && Array.isArray(value))
      for (const entry of value) found.add(String(entry));
    else entries(value, name, found);
  }
  return found;
}

/** The object schemas of a property: itself, and the branches of a type union. */
const objectSchemas = (schema) =>
  [schema, ...(schema.anyOf ?? [])].filter((branch) => branch.properties);

/**
@function formatFindings

@description
The keys of a composed layer which the concepts limit to other formats than
the layer's, eg. mvt_cache on a wkt layer. Before composition a layer may
take its format from a template, so `x-xyz-formats` is only checked here. The
keys of a referenced definition, eg. a style, are not limited by format. A
layer without a string format is skipped; the missing format is an error.

@param {Object} schema The strict schema from buildSchema.
@param {Object} layer A composed layer.
@returns {Array<string>} Messages with paths relative to the layer.
*/
export function formatFindings(schema, layer) {
  if (typeof layer.format !== 'string') return [];
  const findings = [];
  const visit = (value, node, path) => {
    for (const [key, child, property] of declared(value, node)) {
      const formats = property['x-xyz-formats'];
      if (formats && !formats.includes(layer.format))
        findings.push(
          `${path}${key}: only read for format ${formats.join(', ')}, not ${layer.format}`,
        );
      visit(child, property, `${path}${key}.`);
    }
  };
  visit(layer, schema.$defs['layer-partial'] ?? schema.$defs.layer, '');
  return [...new Set(findings)];
}

/** The set keys of an object value with the property schemas declaring them. */
function declared(value, node) {
  if (value === null || typeof value !== 'object' || Array.isArray(value))
    return [];
  return Object.entries(value)
    .filter(([, child]) => child !== null && child !== undefined)
    .flatMap(([key, child]) =>
      objectSchemas(node)
        .map((branch) => branch.properties[key])
        .filter(Boolean)
        .map((property) => [key, child, property]),
    );
}

/** The schema at a local JSON Pointer, eg. #/$defs/dataview/properties/data. */
const resolveRef = (schema, ref) =>
  ref
    .replace(/^#\//, '')
    .split('/')
    .map((part) => part.replaceAll('~1', '/').replaceAll('~0', '~'))
    .reduce((node, part) => node?.[part], schema);

/**
Whether a value meets the condition of an if, or undefined if that is not
known: without a value, or for a condition other than required keys with
enum values, such as the selector of the typed entry keys.
*/
function meets(condition, value) {
  if (value === undefined) return undefined;
  const properties = Object.entries(condition.properties ?? {});
  if (properties.some(([, property]) => !Array.isArray(property?.enum)))
    return undefined;
  if (value === null || typeof value !== 'object' || Array.isArray(value))
    return false;
  return (
    (condition.required ?? []).every((key) => Object.hasOwn(value, key)) &&
    properties.every(
      ([key, { enum: values }]) =>
        !Object.hasOwn(value, key) || values.includes(value[key]),
    )
  );
}

/**
The schemas a node stands for: itself, the definition it references, and the
branches of a type union, an allOf or an if. The value picks the branch of an
if; without one, both branches apply. Annotations of either may apply.
*/
function schemaNodes(schema, node, value) {
  if (!node || typeof node !== 'object') return [];
  const nodes = [node];
  if (node.$ref)
    nodes.push(...schemaNodes(schema, resolveRef(schema, node.$ref), value));
  for (const branch of [...(node.anyOf ?? []), ...(node.allOf ?? [])])
    nodes.push(...schemaNodes(schema, branch, value));
  if (node.if) {
    const met = meets(node.if, value);
    if (met !== false) nodes.push(...schemaNodes(schema, node.then, value));
    if (met !== true) nodes.push(...schemaNodes(schema, node.else, value));
  }
  return nodes;
}

/**
The schemas of a key, or of the array items with [], below some schemas. The
value of the key, if given, picks the branches of an if.
*/
function childNodes(schema, nodes, key, value) {
  return nodes
    .map((node) =>
      key === '[]'
        ? node.items
        : (node.properties?.[key] ??
          (typeof node.additionalProperties === 'object'
            ? node.additionalProperties
            : undefined)),
    )
    .filter(Boolean)
    .flatMap((node) => schemaNodes(schema, node, value));
}

/** The first concept which the schemas annotate. */
const conceptOf = (nodes) =>
  nodes.find((node) => node['x-xyz-concept'])?.['x-xyz-concept'];

/**
The keys of a path, with the index of an array item as a number where the
path names it, eg. layer.infoj[2].field to ['layer', 'infoj', 2, 'field'].
*/
const pathKeys = (path) =>
  Array.isArray(path)
    ? path
    : path
        .replace(/\[(\d*)\]/g, '.[$1]')
        .split('.')
        .filter(Boolean)
        .map((key) => (/^\[\d+\]$/.test(key) ? Number(key.slice(1, -1)) : key));

/** The schema key of a path key: [] for an array index. */
const schemaKey = (key) => (typeof key === 'number' ? '[]' : key);

/** The value of a path key below a value; an item needs its index. */
function childValue(value, key) {
  if (value === null || typeof value !== 'object') return undefined;
  if (Array.isArray(value))
    return typeof key === 'number' ? value[key] : undefined;
  return key === '[]' ? undefined : value[key];
}

/**
Walk the schemas along the keys of a path from a definition. The value of the
definition, if given, picks the branch of each if on the way, eg. the keys of
an entry by its type; without it, both branches apply. Calls step with the
schemas of each key, whether the parent declares the key, and the key.
*/
function walkPath(schema, [def, ...keys], value, step) {
  let current = value;
  let nodes = schemaNodes(schema, schema.$defs?.[def], current);
  for (const key of keys) {
    const declares = nodes.some((node) => node.properties?.[key]);
    current = childValue(current, key);
    nodes = childNodes(schema, nodes, schemaKey(key), current);
    if (step(nodes, declares, key) === false) return nodes;
  }
  return nodes;
}

/**
@function conceptAt

@description
The concept which documents a key, eg. layer.style.theme.type, from the
x-xyz-concept annotations of the schema. A map entry or array item without
its own concept takes the concept of its parent key. With the value of the
definition, a key which typed objects document differently takes the concept
of the object's type, eg. the table of a dataview entry.

@param {Object} schema A schema from buildSchema.
@param {string|Array<string|number>} path A key path from a definition, eg.
layer.infoj[2].field, or its keys, eg. ['layer', 'infoj', 2, 'field'], which
may contain dots; an item is [] or its index.
@param {Object} [value] The value of the definition, eg. the layer.
@returns {string|null} The concept path, or null if no concept documents it.
*/
export function conceptAt(schema, path, value) {
  const keys = pathKeys(path);
  let concept = conceptOf(schemaNodes(schema, schema.$defs?.[keys[0]], value));
  concept ??= null;
  let found = true;
  walkPath(schema, keys, value, (nodes) => {
    if (!nodes.length) return (found = false);
    concept = conceptOf(nodes) ?? concept;
  });
  return found ? concept : null;
}

/**
@function keyPattern

@description
The documented form of a key path, in which the name of a map entry is *, eg.
layer.style.themes.*.type, so the same key of every entry has one pattern. The
first key no schema declares is kept, and so are the keys below it.

@param {Object} schema A schema from buildSchema.
@param {Array<string|number>} keys The keys from a definition, with [] or
the index for an item.
@param {Object} [value] The value of the definition, which picks the keys of
a typed object, see conceptAt.
@returns {string} The pattern, eg. layer.infoj[].field.
*/
export function keyPattern(schema, keys, value) {
  let pattern = keys[0];
  walkPath(schema, keys, value, (nodes, declares, key) => {
    if (schemaKey(key) === '[]') pattern += '[]';
    else pattern += `.${declares || !nodes.length ? key : '*'}`;
  });
  return pattern;
}

/**
The keys of a JSON Pointer into the value of a definition, with the index of
an array item as a number, eg. /infoj/2/field to ['layer', 'infoj', 2, 'field'].
*/
function pointerKeys(def, value, pointer) {
  const keys = [def];
  let current = value;
  for (const segment of pointer.split('/').slice(1)) {
    const key = segment.replaceAll('~1', '/').replaceAll('~0', '~');
    const step = Array.isArray(current) ? Number(key) : key;
    keys.push(step);
    current = childValue(current, step);
  }
  return keys;
}

/**
@function deprecatedFindings

@description
The keys of a value which a concept marks deprecated, with their successor
where the concept names one.

@param {Object} schema A schema from buildSchema.
@param {Object} value A composed locale or layer.
@param {string} def The definition of the value, eg. layer.
@returns {Array<Object>} { path, keys, replacement, concept } with paths from def.
*/
export function deprecatedFindings(schema, value, def) {
  const found = [];
  const visit = (nodes, current, path, keys) => {
    if (Array.isArray(current)) {
      current.forEach((item, index) =>
        visit(
          childNodes(schema, nodes, '[]', item),
          item,
          `${path}[${index}]`,
          [...keys, '[]'],
        ),
      );
      return;
    }
    if (current === null || typeof current !== 'object') return;
    for (const [key, child] of Object.entries(current)) {
      if (child === null || child === undefined) continue;
      const properties = childNodes(schema, nodes, key, child);
      const deprecated = properties.find((node) => node.deprecated);
      if (deprecated)
        found.push({
          path: `${path}.${key}`,
          keys: [...keys, key],
          replacement: deprecated['x-xyz-deprecated'] ?? null,
          concept: deprecated['x-xyz-concept'] ?? null,
        });
      visit(properties, child, `${path}.${key}`, [...keys, key]);
    }
  };
  visit(schemaNodes(schema, schema.$defs?.[def], value), value, def, [def]);
  return found;
}

/** The rule of a validateWorkspace message. */
const messageRule = (message) =>
  message.startsWith('not allowed')
    ? 'undocumented'
    : message.startsWith('missing ')
      ? 'required'
      : 'schema';

/**
A finding from the detail of a validateWorkspace error of a locale or layer
value, with its path in the composed workspace and the concept of the key. A
missing key takes the concept of the first key it names.
*/
function schemaFinding(schema, def, label, value, detail) {
  const { path, message } = detail;
  const rule = messageRule(message);
  const missing = rule === 'required' && /^missing (\S+)/.exec(message)[1];
  // The pointer selects the items, so the value picks the keys of their type.
  const keys = pointerKeys(def, value, detail.pointer);
  return {
    severity: 'error',
    rule,
    path: `${label}${path.slice(def.length)}`,
    key: keyPattern(schema, keys, value),
    message,
    concept:
      rule === 'undocumented'
        ? null
        : conceptAt(schema, missing ? [...keys, missing] : keys, value),
  };
}

/** A source which names a ${NAME} without its SRC_* key in the environment. */
const unmapped = (message) => {
  const name = /\$\{([A-Za-z0-9_]+)\}/.exec(message)?.[1];
  return name ? `; set SRC_${name} in the env file` : '';
};

/**
@function sourceFindings

@description
The sources which could not be loaded as errors.

@param {Array<string>} err The err of composeWorkspace.
@returns {Array<Object>} Findings, see localeFindings.
*/
export const sourceFindings = (err) =>
  err.map((error) =>
    finding('error', 'source', 'source', `${error}${unmapped(error)}`),
  );

/** A finding, with the concept which owns its key if known. */
const finding = (
  severity,
  rule,
  path,
  message,
  { key = path, concept = null } = {},
) => ({
  severity,
  rule,
  path,
  key,
  message,
  concept,
});

/**
The keys of a deprecated finding with the index of each item, read from its
path along its keys, which may contain dots or brackets themselves.
*/
function indexedKeys({ path, keys: [def, ...keys] }) {
  let at = def.length;
  return [
    def,
    ...keys.map((key) => {
      if (key !== '[]') {
        at += key.length + 1;
        return key;
      }
      const index = /^\[(\d+)\]/.exec(path.slice(at));
      at += index[0].length;
      return Number(index[1]);
    }),
  ];
}

/** The deprecated keys of a locale or layer as warnings at a path. */
const deprecatedWarnings = (schema, value, def, label) =>
  deprecatedFindings(schema, value, def).map((found) =>
    finding(
      'warning',
      'deprecated',
      `${label}${found.path.slice(def.length)}`,
      deprecatedMessage(found),
      {
        key: keyPattern(schema, indexedKeys(found), value),
        concept: found.concept,
      },
    ),
  );

/**
@function localeFindings

@description
Validate a composed locale against the strict schema: each layer with all
requirements of a layer, and the locale without its layers. A layer which
fails to compose, a locale which fails, and err entries are errors; warn
entries, keys limited to other formats than the layer's, and deprecated keys
are warnings. A finding which repeats at its path is listed once.

@param {Object} schema The strict schema from buildSchema.
@param {Object} item A composed locale of composeWorkspace.
@returns {Array<Object>} Findings { severity, rule, path, key, message, concept }
with a path such as locales.uk.layers.OSM.format, and its key layer.format.
*/
export function localeFindings(schema, item) {
  const label = `locales.${item.key}`;
  const failed = (path, key, error, prefix = '') =>
    finding('error', 'compose', path, `${prefix}${error}${unmapped(error)}`, {
      key,
    });
  if (item.error) return [failed(label, 'locale', item.error)];
  const { layers, ...locale } = stripComposed(item.locale);
  const findings = [
    ...validateWorkspace(schema, locale, 'locale').details.map((detail) =>
      schemaFinding(schema, 'locale', label, locale, detail),
    ),
    ...deprecatedWarnings(schema, locale, 'locale', label),
    ...item.missing.map(({ key, error }) =>
      failed(`${label}.layers.${key}`, 'layer', error, 'not composed: '),
    ),
    ...item.layers.flatMap((layer) =>
      layerFindings(schema, layer, `${label}.layers.${layer.key}`),
    ),
  ];
  for (const error of entries(item, 'err'))
    findings.push(finding('error', 'xyz', label, error, { key: 'locale' }));
  for (const warning of entries(item, 'warn'))
    findings.push(finding('warning', 'xyz', label, warning, { key: 'locale' }));
  const seen = new Set();
  return findings.filter(({ severity, path, message }) => {
    const id = `${severity} ${path}: ${message}`;
    return !seen.has(id) && seen.add(id);
  });
}

/** The findings of a composed layer: schema errors, formats and deprecated keys. */
function layerFindings(schema, layer, path) {
  const stripped = stripComposed(layer);
  return [
    ...validateWorkspace(schema, stripped, 'layer').details.map((detail) =>
      schemaFinding(schema, 'layer', path, stripped, detail),
    ),
    // Formats are advisory: a key on another format is ignored, not fatal.
    ...formatFindings(schema, layer).map((message) => {
      const at = message.indexOf(': ');
      const key = message.slice(0, at);
      return finding(
        'warning',
        'format',
        `${path}.${key}`,
        message.slice(at + 2),
        {
          key: `layer.${key}`,
          concept: conceptAt(schema, `layer.${key}`, layer),
        },
      );
    }),
    ...deprecatedWarnings(schema, stripped, 'layer', path),
  ];
}

/** The message of a deprecated key. */
const deprecatedMessage = ({ replacement }) =>
  replacement ? `deprecated; use ${replacement}` : 'deprecated';

/**
@function validateComposed

@description
The findings of a composed workspace as messages, eg.
locales.uk.layers.OSM.format: expected string, got integer.

@param {Object} schema The strict schema from buildSchema.
@param {Object} composed The result of composeFile.
@returns {Object} { errors, warnings }
*/
export function validateComposed(schema, composed) {
  const findings = [
    ...sourceFindings(composed.err),
    ...composed.locales.flatMap((item) => localeFindings(schema, item)),
  ];
  const messages = (severity) =>
    findings
      .filter((finding) => finding.severity === severity)
      .map(({ path, message }) => `${path}: ${message}`);
  return { errors: messages('error'), warnings: messages('warning') };
}

/**
The repository test workspaces which are complete deployments. The XYZ test
assets are partial by design, eg. layers without a format for the getLayer
tests, and are not composed.
*/
export const COMPOSED_WORKSPACES = [
  'apps/mapp/tests/workspaces/_workspace.json',
  'apps/ui/tests/workspaces/_workspace.json',
  'packages/testhost/workspaces/testview.json',
  'public/workspace.json',
];

/**
@function checkComposed
@async

@description
Compose the combined concept examples and the complete test workspaces, and
validate them against the strict schema. Findings in the combined examples
are errors; findings in the test workspaces are warnings, as they are for
the uncomposed test workspaces. The combined examples are written to the
ignored generated workspace first.

@param {string} root The repository root, from which file: sources resolve.
@param {Object} schema The strict schema from buildSchema.
@returns {Promise<Object>} { errors, warnings }
*/
export async function checkComposed(root, schema) {
  const errors = [];
  const warnings = [];
  // Test bundles which do not document locales cannot describe a workspace.
  if (schema.properties?.locales) {
    const examples = validateComposed(
      schema,
      await composeFile(writeExamples(root), root),
    );
    errors.push(...examples.errors.map((error) => `${GENERATED}: ${error}`));
    warnings.push(
      ...examples.warnings.map((warning) => `${GENERATED}: ${warning}`),
    );
  }
  for (const file of COMPOSED_WORKSPACES) {
    if (!existsSync(resolve(root, file))) continue;
    const result = validateComposed(schema, await composeFile(file, root));
    for (const finding of [...result.errors, ...result.warnings])
      warnings.push(`${file}: composed ${finding}`);
  }
  return { errors, warnings };
}
