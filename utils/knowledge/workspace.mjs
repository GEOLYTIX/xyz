#!/usr/bin/env node

/**
## /utils/knowledge/workspace

Check a deployment workspace in the form the XYZ API serves it: compose it
offline with this checkout's workspace modules, validate every composed
locale and layer against the strict schema, list its template scopes, and
report what anonymous users and each role get.

Deployment workspaces reference their sources as ${NAME}, eg.
${TEMPLATES}/layers/countries.json, which the XYZ API resolves with the
SRC_NAME environment variable. The env file maps each SRC_* key to a local
checkout with a file: path relative to the XYZ_CWD, which is the folder of
the env file unless --cwd is given. LEGACY_ROLES is read too, as it changes
which scopes a role grants. Other keys of the env file are ignored, no remote
source is fetched, and no module template is imported.

Run it from an XYZ checkout of the release the deployment runs, so the
composition is the one that release serves. Paths are relative to the
directory the command was started from.

@example
pnpm workspace:check ../deployment/client/workspace.json --env ../deployment/local.env
pnpm workspace:check workspace.json --env local.env --roles europe,analyst+europe --json

@requires /utils/knowledge/compose
@requires /utils/knowledge/schema

@module /utils/knowledge/workspace
*/
import { existsSync, readFileSync, realpathSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isDeepStrictEqual, parseArgs, parseEnv } from 'node:util';
import {
  composeWorkspace,
  localeFindings,
  sourceFindings,
  stripComposed,
} from './compose.mjs';
import { buildSchema } from './schema.mjs';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));

/** The label of the anonymous user in the role report. */
export const ANONYMOUS = 'anonymous';

/**
@function roleUsers

@description
The users of the role report. Without a list, anonymous, one user for each
template scope, and one for each role a scope names, eg. uk.leeds, uk and leeds
for the scope uk.leeds. A nested scope is only granted by the joined role, while
a roles object is gated by the plain role. A listed user is a role, or roles
joined with +, eg. europe+analyst. The wildcard role * is granted to every user,
so neither it nor a scope which contains it is a user of its own.

@param {Array<string>} scopes The template scopes of the workspace.
@param {Array<string>} [roles] The users to report, eg. ['europe', 'a+b'].
@returns {Object<string,Object>} Users by label; anonymous is undefined.
*/
export function roleUsers(scopes, roles) {
  const labels =
    roles ??
    [...new Set(scopes.flatMap((scope) => [scope, ...scope.split('.')]))]
      .filter((role) => role && !role.split('.').includes('*'))
      .sort((a, b) => a.localeCompare(b));
  const users = { [ANONYMOUS]: undefined };
  for (const label of labels)
    users[label] = { roles: label.split('+').filter(Boolean) };
  return users;
}

/**
Flatten a value into its leaf paths and JSON values, eg. { filter: { a: 1 } }
into { 'filter.a': '1' }. Empty objects and arrays are leaves.
*/
function leaves(value, path = '', result = {}) {
  const children =
    value !== null && typeof value === 'object'
      ? Array.isArray(value)
        ? value.map((child, index) => [`${path}[${index}]`, child])
        : Object.entries(value).map(([key, child]) => [
            path ? `${path}.${key}` : key,
            child,
          ])
      : [];
  if (!children.length) result[path] = JSON.stringify(value);
  for (const [childPath, child] of children) leaves(child, childPath, result);
  return result;
}

/**
@function keyChanges

@description
The leaf paths of a composed object which differ from another composition of
it, as added (+), removed (-) and changed (~) entries, sorted by path.

@param {Object} base The composition to compare with, eg. anonymous.
@param {Object} other The composition for a role.
@returns {Array<string>} Changes, eg. ['+ filter.default.continent.in[0]'].
*/
export function keyChanges(base, other) {
  // Most layers are the same for every user.
  if (isDeepStrictEqual(base, other)) return [];
  const a = leaves(base);
  const b = leaves(other);
  const changes = [];
  for (const path of new Set([...Object.keys(a), ...Object.keys(b)])) {
    if (!Object.hasOwn(a, path)) changes.push(['+', path]);
    else if (!Object.hasOwn(b, path)) changes.push(['-', path]);
    else if (a[path] !== b[path]) changes.push(['~', path]);
  }
  return changes
    .sort((x, y) => x[1].localeCompare(y[1]))
    .map(([sign, path]) => `${sign} ${path}`);
}

/** A composed locale without its layers and the keys composition adds. */
const localeKeys = (locale) => {
  const { layers, ...rest } = stripComposed(locale);
  return rest;
};

/** The most paths a grouped finding lists. */
const EXAMPLES = 5;

/**
@function findingGroups

@description
Group findings by their severity, rule, key and message. A layer template is
composed into many locales and a theme has many categories, so one key of a
template can be found in thousands of places.

@returns {Object} { add, list } where add takes findings and list returns the
groups { severity, rule, key, message, concept, count, paths }: errors first,
then by count. paths holds the first places as examples.
*/
export function findingGroups() {
  const groups = new Map();
  const add = (findings) => {
    for (const { path, ...finding } of findings) {
      const { severity, rule, key, message } = finding;
      const id = JSON.stringify([severity, rule, key, message]);
      if (!groups.has(id)) groups.set(id, { ...finding, count: 0, paths: [] });
      const group = groups.get(id);
      group.count++;
      if (group.paths.length < EXAMPLES) group.paths.push(path);
    }
  };
  const list = () =>
    [...groups.values()].sort(
      (a, b) =>
        a.severity.localeCompare(b.severity) ||
        b.count - a.count ||
        a.key.localeCompare(b.key) ||
        a.message.localeCompare(b.message),
    );
  return { add, list };
}

/**
@function roleReporter

@description
What each user gets: the locales and layers composed for them, and for each
locale and layer which anonymous users also get, the keys their roles change.
Locales a user may not access are left out, as the XYZ API returns none of
their nested locales either. The report is sorted, so a diff between two runs
shows a change of access.

Anonymous must be the first user visited for a locale. Only the anonymous
composition of the current locale is kept, to compare the other users with.

@param {Array<string>} labels The users, in the order of the report.
@returns {Object} { visit, report } where visit takes a composed locale and the
label of its user, and report returns
{ [user]: { [locale]: { keys, layers: { [layer]: keys } } } } where keys lists
the changes against anonymous, or is true for a locale or layer which anonymous
users do not get.
*/
export function roleReporter(labels) {
  const users = Object.fromEntries(labels.map((label) => [label, {}]));
  let base = {};
  const visit = (item, label) => {
    if (label === ANONYMOUS)
      base = {
        key: item.key,
        error: item.error,
        locale: item.locale && localeKeys(item.locale),
        layers: new Map(
          item.layers?.map((layer) => [layer.key, stripComposed(layer)]),
        ),
      };
    if (item.error) return;
    const open = base.key === item.key && !base.error;
    const layers = {};
    for (const layer of [...item.layers].sort((a, b) =>
      a.key < b.key ? -1 : 1,
    ))
      layers[layer.key] =
        open && base.layers.has(layer.key)
          ? keyChanges(base.layers.get(layer.key), stripComposed(layer))
          : true;
    users[label][item.key] = {
      keys: open ? keyChanges(base.locale, localeKeys(item.locale)) : true,
      layers,
    };
  };
  const report = () =>
    Object.fromEntries(
      Object.entries(users).map(([label, locales]) => [
        label,
        Object.fromEntries(
          Object.keys(locales)
            .sort()
            .map((key) => [key, locales[key]]),
        ),
      ]),
    );
  return { visit, report };
}

/**
@function unreached

@description
The locales and layers of the admin composition which no user of the role
report gets, eg. a layer gated by the role leeds in a locale with the role uk,
which needs a user with both roles. The layers of an unreached locale are not
listed.

@param {Array<Object>} locales The admin's locales as { key, layers }, with
the keys of their layers.
@param {Object} report The report of roleReporter.
@returns {Array<string>} Sorted paths, eg. ['locales.uk.layers.sites'].
*/
export function unreached(locales, report) {
  const users = Object.values(report);
  const paths = [];
  for (const { key, layers } of locales) {
    const entries = users.map((user) => user[key]).filter(Boolean);
    if (!entries.length) {
      paths.push(`locales.${key}`);
      continue;
    }
    for (const layer of layers)
      if (!entries.some((entry) => Object.hasOwn(entry.layers, layer)))
        paths.push(`locales.${key}.layers.${layer}`);
  }
  return paths.sort();
}

/**
@function checkWorkspace
@async

@description
Compose a workspace for an admin, anonymous users and each role, and validate
the admin composition, which merges every role, against the strict schema.

@param {Object} params
@property {string} params.file The workspace file.
@property {string} params.cwd The XYZ_CWD which file: sources resolve from.
@property {Object} [params.env] The environment; only SRC_* and LEGACY_ROLES are used.
@property {Array<string>} [params.roles] The users of the role report, see roleUsers.
@property {Object} [params.schema] The strict schema; built from this checkout by default.
@returns {Promise<Object>} { workspace, findings, scopes, roles, unreached }
*/
export async function checkWorkspace({ file, cwd, env, roles, schema }) {
  schema ??= buildSchema(ROOT, { strict: true });
  const workspace = resolve(cwd, file);
  const groups = findingGroups();
  const locales = [];
  let reporter = roleReporter([]);
  const { err, scopes } = await composeWorkspace({
    file: workspace,
    cwd,
    env,
    visitAdmin: (item) => {
      groups.add(localeFindings(schema, item));
      if (!item.error)
        locales.push({
          key: item.key,
          layers: item.layers.map((layer) => layer.key),
        });
    },
    // The template scopes, and so the roles, are only known once composed.
    users: (templateScopes) => {
      const users = roleUsers(templateScopes, roles);
      reporter = roleReporter(Object.keys(users));
      return users;
    },
    visitUser: (item, label) => reporter.visit(item, label),
  });
  groups.add(sourceFindings(err));
  const report = reporter.report();
  return {
    workspace,
    findings: groups.list(),
    scopes,
    roles: report,
    unreached: unreached(locales, report),
  };
}

/** The text of the role report of one user. */
function userLines(locales) {
  const lines = [];
  const changes = (keys, indent) =>
    keys === true ? [] : keys.map((change) => `${indent}${change}`);
  for (const [key, { keys, layers }] of Object.entries(locales)) {
    lines.push(`    ${key}${keys === true ? ' (not anonymous)' : ''}`);
    lines.push(...changes(keys, '        '));
    for (const [layer, layerKeys] of Object.entries(layers)) {
      lines.push(
        `      ${layer}${layerKeys === true ? ' (not anonymous)' : ''}`,
      );
      lines.push(...changes(layerKeys, '          '));
    }
  }
  return lines.length ? lines : ['    no locales'];
}

const plural = (count, noun) => `${count} ${noun}${count === 1 ? '' : 's'}`;

/**
@function formatReport

@description
The report of checkWorkspace as text: the grouped errors and warnings with an
example and the concept which owns each key, the template scopes, the role report, and what no
reported user gets.

@param {Object} report The result of checkWorkspace.
@returns {string}
*/
export function formatReport(report) {
  const lines = [`Workspace ${report.workspace}`];
  for (const severity of ['error', 'warning']) {
    const found = report.findings.filter((f) => f.severity === severity);
    const places = found.reduce((sum, { count }) => sum + count, 0);
    lines.push(
      '',
      `${plural(found.length, severity)} in ${plural(places, 'place')}`,
    );
    for (const { key, message, rule, concept, count, paths } of found) {
      lines.push(
        `  ${key}: ${message} [${rule}]${concept ? ` (${concept})` : ''}`,
        `      ${count > 1 ? `${count} places, eg. ` : ''}${paths[0]}`,
      );
    }
  }
  lines.push('', `Template scopes: ${report.scopes.join(', ') || 'none'}`);
  lines.push('', 'Roles (keys changed against anonymous):');
  for (const [user, locales] of Object.entries(report.roles))
    lines.push(`  ${user}`, ...userLines(locales));
  if (report.unreached.length)
    lines.push(
      '',
      'Not reached by these users; add a user with --roles, eg. a+b:',
      ...report.unreached.map((path) => `  ${path}`),
    );
  return lines.join('\n');
}

/** Run the check from the command line. */
async function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      env: { type: 'string' },
      cwd: { type: 'string' },
      roles: { type: 'string', multiple: true },
      json: { type: 'boolean' },
    },
  });
  // pnpm runs a script in the package root; paths are the caller's.
  const base = process.env.INIT_CWD ?? process.cwd();
  if (positionals.length !== 1) {
    console.error(
      'Usage: pnpm workspace:check <workspace.json> [--env <file>] [--cwd <dir>] [--roles <role[+role]>,...] [--json]',
    );
    process.exit(2);
  }
  const file = resolve(base, positionals[0]);
  const envFile = values.env && resolve(base, values.env);
  for (const path of [file, envFile].filter(Boolean))
    if (!existsSync(path)) {
      console.error(`Not found: ${path}`);
      process.exit(2);
    }
  const report = await checkWorkspace({
    file,
    cwd: values.cwd ? resolve(base, values.cwd) : dirname(envFile ?? file),
    env: envFile ? parseEnv(readFileSync(envFile, 'utf8')) : {},
    roles: values.roles?.flatMap((value) => value.split(',')).filter(Boolean),
  });
  console.log(
    values.json ? JSON.stringify(report, null, 2) : formatReport(report),
  );
  if (report.findings.some((finding) => finding.severity === 'error'))
    process.exitCode = 1;
}

if (
  process.argv[1] &&
  realpathSync(resolve(process.argv[1])) ===
    realpathSync(fileURLToPath(import.meta.url))
)
  await main();
