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
is reported as an err entry.

The XYZ modules read the workspace from xyzEnv.WORKSPACE and file sources
relative to xyzEnv.XYZ_CWD. Each composition runs with an xyzEnv of only
these keys, not the caller's, so a developer's CUSTOM_TEMPLATES or SIGN_*
keys are not loaded. The environment and fetch are restored afterwards;
compositions run one at a time.

@requires /workspace/cache
@requires /workspace/getLocale
@requires /workspace/getLayer
@requires /provider/getSrc
@requires /utils/knowledge/examples
@requires /utils/knowledge/schema

@module /utils/knowledge/compose
*/
import { existsSync } from 'node:fs';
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
const ADMIN = { roles: true };

/** The fetch of an offline composition, which requests no remote source. */
export async function offlineFetch(url) {
  throw new Error(`remote source not fetched offline: ${url}`);
}

/**
Run a composition with the XYZ environment of a workspace file, and only
that, offline. The XYZ modules log a source which fails to load; the
composition reports it as an err entry, so the console is quiet meanwhile.
*/
async function withWorkspace(file, cwd, compose) {
  const previous = globalThis.xyzEnv;
  const { fetch } = globalThis;
  const { error, log } = console;
  console.error = console.log = () => {};
  globalThis.fetch = offlineFetch;
  globalThis.xyzEnv = {
    // The file provider takes a path relative to XYZ_CWD.
    WORKSPACE: `file:./${relative(cwd, resolve(cwd, file)).split(sep).join('/')}`,
    WORKSPACE_AGE: 0,
    XYZ_CWD: cwd,
  };
  try {
    return await compose();
  } finally {
    globalThis.xyzEnv = previous;
    globalThis.fetch = fetch;
    Object.assign(console, { error, log });
  }
}

/**
@function composeLocale
@async

@description
Compose a locale and each of its layers, as the workspace API's getLocale
with layers does, but keep the error of a layer which fails to compose. The
nested locales of a locale are composed recursively.

@param {Array<string>} keys The locale key, and the keys of its parents.
@param {Array<Object>} result The composed locales, which this appends to.
*/
async function composeLocale(keys, result) {
  const { getLayer, getLocale } = await xyzModules();
  const locale = await getLocale({ locale: [...keys], user: ADMIN });
  if (locale instanceof Error) {
    result.push({ key: keys.join(','), error: locale.message });
    return;
  }
  const layers = [];
  const missing = [];
  for (const key of Object.keys(locale.layers ?? {})) {
    const layer = await getLayer({ layer: key, user: ADMIN }, locale);
    if (layer instanceof Error) missing.push({ key, error: layer.message });
    else layers.push(layer);
  }
  result.push({ key: locale.key, locale, layers, missing });
  for (const nested of Array.isArray(locale.locales) ? locale.locales : [])
    await composeLocale([...keys, nested], result);
}

/**
@function composeFile
@async

@description
Compose a file workspace offline.

@param {string} file The workspace file, relative to cwd or absolute.
@param {string} cwd The directory file: sources resolve from, the XYZ_CWD.
@returns {Promise<Object>} { locales, err } where each locale has its
composed locale and layers, and the layers which failed with their error;
err lists the sources which could not be loaded.
*/
export function composeFile(file, cwd) {
  return withWorkspace(file, cwd, async () => {
    const { cacheSources, workspaceCache } = await xyzModules();
    const workspace = await workspaceCache(true);
    if (workspace.error) return { locales: [], err: [workspace.message] };
    const err = await cacheSources(workspace);
    const locales = [];
    for (const key of Object.keys(workspace.locales))
      await composeLocale([key], locales);
    return { locales, err };
  });
}

/** A composed locale or layer without the keys composition adds. */
function stripComposed(obj) {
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
  return layerFindings(schema, layer, (key, child, property) => {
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

@param {Object} schema The strict schema from buildSchema.
@param {Object} layer A composed layer.
@returns {Array<string>} Messages with paths relative to the layer.
*/
export function recommendedFindings(schema, layer) {
  return layerFindings(schema, layer, (key, child, property) => {
    const range = property['x-xyz-recommended'];
    if (!range || typeof child !== 'number') return;
    if (range.minimum !== undefined && child < range.minimum)
      return `${key}: ${child} is below the recommended minimum ${range.minimum}; see ${property['x-xyz-concept']}`;
    if (range.maximum !== undefined && child > range.maximum)
      return `${key}: ${child} is above the recommended maximum ${range.maximum}; see ${property['x-xyz-concept']}`;
  });
}

/** Visit the declared keys of a layer and collect the messages of check. */
function layerFindings(schema, layer, check) {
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
@function validateComposed

@description
Validate a composed workspace against the strict schema: each layer with
all requirements of a layer, and each locale without its layers. A layer
which fails to compose, a locale which fails, and err entries are errors;
warn entries, keys limited to other formats than the layer's, and values
outside a recommended range are warnings.

@param {Object} schema The strict schema from buildSchema.
@param {Object} composed The result of composeFile.
@returns {Object} { errors, warnings } with paths such as
locales.uk.layers.OSM.format.
*/
export function validateComposed(schema, composed) {
  const errors = composed.err.map((error) => `source: ${error}`);
  const warnings = [];
  for (const item of composed.locales) {
    const label = `locales.${item.key}`;
    if (item.error) {
      errors.push(`${label}: ${item.error}`);
      continue;
    }
    const { layers, ...locale } = stripComposed(item.locale);
    for (const error of validateWorkspace(schema, locale, 'locale').errors)
      errors.push(error.replace(/^locale/, label));
    for (const { key, error } of item.missing)
      errors.push(`${label}.layers.${key}: not composed: ${error}`);
    for (const layer of item.layers) {
      const path = `${label}.layers.${layer.key}`;
      for (const error of validateWorkspace(
        schema,
        stripComposed(layer),
        'layer',
      ).errors)
        errors.push(error.replace(/^layer/, path));
      // Formats and recommended ranges are advisory: the layer still works.
      for (const finding of [
        ...formatFindings(schema, layer),
        ...recommendedFindings(schema, layer),
      ])
        warnings.push(`${path}.${finding}`);
    }
    for (const error of entries(item, 'err')) errors.push(`${label}: ${error}`);
    for (const warning of entries(item, 'warn'))
      warnings.push(`${label}: ${warning}`);
  }
  return {
    errors: [...new Set(errors)],
    warnings: [...new Set(warnings)],
  };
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
