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
  return declaredFindings(schema, layer, (key, child, property) => {
    const formats = property['x-xyz-formats'];
    if (formats && !formats.includes(layer.format))
      return `${key}: only read for format ${formats.join(', ')}, not ${layer.format}`;
  });
}

/**
@function recommendedFindings

@description
The numeric values of a composed layer outside the range the concepts
recommend with `x-xyz-recommended`, eg. a cluster distance below the icon
size. The value is valid, so this is a warning; the concept says why.

Unlike the formats, a recommendation applies wherever its key is used: in a
referenced definition, eg. style.icon.scale in layer.style.default, an array
item or a named map entry, eg. a theme of layer.style.themes.

@param {Object} schema The strict schema from buildSchema.
@param {Object} layer A composed layer.
@returns {Array<string>} Messages with paths relative to the layer, eg.
style.default.icon.scale: 5 is above the recommended maximum 3.
*/
export function recommendedFindings(schema, layer) {
  const findings = [];
  walkSchema(schema, layer, 'layer', (nodes, child, path) => {
    if (typeof child !== 'number') return;
    const range = nodes.find((node) => node['x-xyz-recommended'])?.[
      'x-xyz-recommended'
    ];
    if (!range) return;
    const key = path.slice('layer.'.length);
    if (range.minimum !== undefined && child < range.minimum)
      findings.push(
        `${key}: ${child} is below the recommended minimum ${range.minimum}`,
      );
    else if (range.maximum !== undefined && child > range.maximum)
      findings.push(
        `${key}: ${child} is above the recommended maximum ${range.maximum}`,
      );
  });
  return [...new Set(findings)];
}

/**
Visit every set key of a value with the schemas which declare it: properties,
the definitions they reference, array items and named map entries.

@param {Object} schema A schema from buildSchema.
@param {Object} value A composed locale or layer.
@param {string} def The definition of the value, eg. layer.
@param {Function} visit Called with the schemas, the value and the path of
each key, eg. layer.infoj[2].field, and the keys, with [] for an item.
*/
function walkSchema(schema, value, def, visit) {
  const step = (nodes, current, path, keys) => {
    if (Array.isArray(current)) {
      const items = childNodes(schema, nodes, '[]');
      current.forEach((item, index) =>
        step(items, item, `${path}[${index}]`, [...keys, '[]']),
      );
      return;
    }
    if (current === null || typeof current !== 'object') return;
    for (const [key, child] of Object.entries(current)) {
      if (child === null || child === undefined) continue;
      const properties = childNodes(schema, nodes, key);
      visit(properties, child, `${path}.${key}`, [...keys, key]);
      step(properties, child, `${path}.${key}`, [...keys, key]);
    }
  };
  step(schemaNodes(schema, schema.$defs?.[def]), value, def, [def]);
}

/** Visit the declared keys of a layer and collect the messages of check. */
function declaredFindings(schema, layer, check) {
  const findings = [];
  const visit = (value, node, path) => {
    for (const [key, child, property] of declared(value, node)) {
      const message = check(key, child, property);
      if (message) findings.push(`${path}${message}`);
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

/**
The schemas a node stands for: itself, the definition it references, and the
branches of a type union or an allOf. Annotations of either may apply.
*/
function schemaNodes(schema, node) {
  if (!node || typeof node !== 'object') return [];
  const nodes = [node];
  if (node.$ref)
    nodes.push(
      ...schemaNodes(schema, schema.$defs[node.$ref.split('/').pop()]),
    );
  for (const branch of [...(node.anyOf ?? []), ...(node.allOf ?? [])])
    nodes.push(...schemaNodes(schema, branch));
  return nodes;
}

/** The schemas of a key, or of the array items with [], below some schemas. */
function childNodes(schema, nodes, key) {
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
    .flatMap((node) => schemaNodes(schema, node));
}

/** The first concept which the schemas annotate. */
const conceptOf = (nodes) =>
  nodes.find((node) => node['x-xyz-concept'])?.['x-xyz-concept'];

/**
@function conceptAt

@description
The concept which documents a key, eg. layer.style.theme.type, from the
x-xyz-concept annotations of the schema. A map entry or array item without
its own concept takes the concept of its parent key.

@param {Object} schema A schema from buildSchema.
@param {string|Array<string>} path A key path from a definition, eg.
layer.infoj[2].field, or its keys, eg. ['layer', 'infoj', '[]', 'field'], which
may contain dots.
@returns {string|null} The concept path, or null if no concept documents it.
*/
export function conceptAt(schema, path) {
  const [def, ...keys] = Array.isArray(path)
    ? path
    : path
        .replace(/\[\d*\]/g, '.[]')
        .split('.')
        .filter(Boolean);
  let nodes = schemaNodes(schema, schema.$defs?.[def]);
  let concept = conceptOf(nodes) ?? null;
  for (const key of keys) {
    nodes = childNodes(schema, nodes, key);
    if (!nodes.length) return null;
    concept = conceptOf(nodes) ?? concept;
  }
  return concept;
}

/**
@function keyPattern

@description
The documented form of a key path, in which the name of a map entry is *, eg.
layer.style.themes.*.type, so the same key of every entry has one pattern. The
first key no schema declares is kept, and so are the keys below it.

@param {Object} schema A schema from buildSchema.
@param {Array<string>} keys The keys from a definition, with [] for an item.
@returns {string} The pattern, eg. layer.infoj[].field.
*/
export function keyPattern(schema, [def, ...keys]) {
  let nodes = schemaNodes(schema, schema.$defs?.[def]);
  let pattern = def;
  for (const key of keys) {
    const declares = nodes.some((node) => node.properties?.[key]);
    nodes = childNodes(schema, nodes, key);
    if (key === '[]') pattern += '[]';
    else pattern += `.${declares || !nodes.length ? key : '*'}`;
  }
  return pattern;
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
  walkSchema(schema, value, def, (properties, child, path, keys) => {
    const deprecated = properties.find((node) => node.deprecated);
    if (deprecated)
      found.push({
        path,
        keys,
        replacement: deprecated['x-xyz-deprecated'] ?? null,
        concept: deprecated['x-xyz-concept'] ?? null,
      });
  });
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
A finding from the detail of a validateWorkspace error of a locale or layer,
with its path in the composed workspace and the concept of the key. A missing
key takes the concept of the first key it names.
*/
function schemaFinding(schema, def, label, { path, keys, message }) {
  const rule = messageRule(message);
  const missing = rule === 'required' && /^missing (\S+)/.exec(message)[1];
  return {
    severity: 'error',
    rule,
    path: `${label}${path.slice(def.length)}`,
    key: keyPattern(schema, keys),
    message,
    concept:
      rule === 'undocumented'
        ? null
        : conceptAt(schema, missing ? [...keys, missing] : keys),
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

/** The deprecated keys of a locale or layer as warnings at a path. */
const deprecatedWarnings = (schema, value, def, label) =>
  deprecatedFindings(schema, value, def).map((found) =>
    finding(
      'warning',
      'deprecated',
      `${label}${found.path.slice(def.length)}`,
      deprecatedMessage(found),
      { key: keyPattern(schema, found.keys), concept: found.concept },
    ),
  );

/**
@function localeFindings

@description
Validate a composed locale against the strict schema: each layer with all
requirements of a layer, and the locale without its layers. A layer which
fails to compose, a locale which fails, and err entries are errors; warn
entries, keys limited to other formats than the layer's, values outside a
recommended range, and deprecated keys are warnings. A finding which repeats at its path is listed once.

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
      schemaFinding(schema, 'locale', label, detail),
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

/** The findings of a composed layer: schema errors, formats, recommended ranges and deprecated keys. */
function layerFindings(schema, layer, path) {
  const stripped = stripComposed(layer);
  return [
    ...validateWorkspace(schema, stripped, 'layer').details.map((detail) =>
      schemaFinding(schema, 'layer', path, detail),
    ),
    // Formats and recommended ranges are advisory: the layer still works.
    ...formatFindings(schema, layer).map(advisory(schema, 'format', path)),
    ...recommendedFindings(schema, layer).map(
      advisory(schema, 'recommended', path),
    ),
    ...deprecatedWarnings(schema, stripped, 'layer', path),
  ];
}

/** A warning from a message of formatFindings or recommendedFindings. */
const advisory = (schema, rule, path) => (message) => {
  const at = message.indexOf(': ');
  const key = message.slice(0, at);
  return finding('warning', rule, `${path}.${key}`, message.slice(at + 2), {
    key: `layer.${key}`,
    concept: conceptAt(schema, `layer.${key}`),
  });
};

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
