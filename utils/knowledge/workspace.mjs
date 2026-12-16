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
import { parseArgs, parseEnv } from 'node:util';
import {
  composedFindings,
  composeWorkspace,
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

/**
@function roleReport

@description
What each user gets: the locales and layers composed for them, and for each
locale and layer which anonymous users also get, the keys their roles change.
Locales a user may not access are left out, as the XYZ API returns none of
their nested locales either. The report is sorted, so a diff between two runs
shows a change of access.

@param {Object} users The users of composeWorkspace, by label.
@returns {Object} { [user]: { [locale]: { keys, layers: { [layer]: keys } } } }
where keys lists the changes against anonymous, or is true for a locale or
layer which anonymous users do not get.
*/
export function roleReport(users) {
  const index = (locales) =>
    Object.fromEntries(
      (locales ?? [])
        .filter((item) => !item.error)
        .map((item) => [
          item.key,
          {
            locale: item.locale,
            layers: Object.fromEntries(
              item.layers.map((layer) => [layer.key, layer]),
            ),
          },
        ]),
    );
  const anonymous = index(users[ANONYMOUS]);
  const report = {};
  for (const [label, locales] of Object.entries(users)) {
    report[label] = {};
    const composed = index(locales);
    for (const key of Object.keys(composed).sort()) {
      const { locale, layers } = composed[key];
      const base = anonymous[key];
      const entry = {
        keys: base
          ? keyChanges(localeKeys(base.locale), localeKeys(locale))
          : true,
        layers: {},
      };
      for (const layerKey of Object.keys(layers).sort())
        entry.layers[layerKey] = base?.layers[layerKey]
          ? keyChanges(
              stripComposed(base.layers[layerKey]),
              stripComposed(layers[layerKey]),
            )
          : true;
      report[label][key] = entry;
    }
  }
  return report;
}

/**
@function unreached

@description
The locales and layers of the admin composition which no user of the role
report gets, eg. a layer gated by the role leeds in a locale with the role uk,
which needs a user with both roles. The layers of an unreached locale are not
listed.

@param {Array<Object>} locales The admin composition of composeWorkspace.
@param {Object} report The result of roleReport.
@returns {Array<string>} Sorted paths, eg. ['locales.uk.layers.sites'].
*/
export function unreached(locales, report) {
  const users = Object.values(report);
  const paths = [];
  for (const { key, error, layers } of locales) {
    if (error) continue;
    const entries = users.map((user) => user[key]).filter(Boolean);
    if (!entries.length) {
      paths.push(`locales.${key}`);
      continue;
    }
    for (const layer of layers)
      if (!entries.some((entry) => Object.hasOwn(entry.layers, layer.key)))
        paths.push(`locales.${key}.layers.${layer.key}`);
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
  // The template scopes, and so the roles, are only known once composed.
  const scoped = await composeWorkspace({ file: workspace, cwd, env });
  const composed = await composeWorkspace({
    file: workspace,
    cwd,
    env,
    users: roleUsers(scoped.scopes, roles),
  });
  const report = roleReport(composed.users);
  return {
    workspace,
    findings: composedFindings(schema, composed),
    scopes: composed.scopes,
    roles: report,
    unreached: unreached(composed.locales, report),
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

/**
@function formatReport

@description
The report of checkWorkspace as text: errors and warnings with the concept
which owns each key, the template scopes, the role report, and what no
reported user gets.

@param {Object} report The result of checkWorkspace.
@returns {string}
*/
export function formatReport(report) {
  const lines = [`Workspace ${report.workspace}`];
  for (const severity of ['error', 'warning']) {
    const found = report.findings.filter((f) => f.severity === severity);
    lines.push(
      '',
      `${found.length} ${severity}${found.length === 1 ? '' : 's'}`,
    );
    for (const finding of found)
      lines.push(
        `  ${finding.path}: ${finding.message} [${finding.rule}]${finding.concept ? ` (${finding.concept})` : ''}`,
      );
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
