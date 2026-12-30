#!/usr/bin/env node

/**
## /utils/knowledge/workspace

Check a deployment workspace in the form the XYZ API serves it: compose it
offline with this checkout's workspace modules, validate every composed
locale and layer against the strict schema, and test each role: a user with the
role gets the workspace, and the query handler accepts the queries of what
they get.

Deployment workspaces reference their sources as ${NAME}, eg.
${TEMPLATES}/layers/countries.json, which the XYZ API resolves with the
SRC_NAME environment variable. The env file maps each SRC_* key to a local
checkout with a file: path relative to the XYZ_CWD, which is the folder of
the env file unless --cwd is given. LEGACY_ROLES is read too, as it changes
which scopes a role grants, and the names of the DBS_* keys, but not their
values. Other keys of the env file are ignored, no remote source is fetched, no
module template is imported, and no database is queried.

Run it from an XYZ checkout of the release the deployment runs, so the
composition is the one that release serves. Paths are relative to the
directory the command was started from.

The schema is built from the knowledge of this checkout. --knowledge adds the
keys of a further bundle, eg. a plugin folder ../plugins/v5.0.0 or its
knowledge folder, which the core knowledge does not document; it may
be repeated.

@example
pnpm workspace:check ../deployment/client/workspace.json --env ../deployment/local.env
pnpm workspace:check workspace.json --env local.env --roles europe,analyst+europe --json
pnpm workspace:check workspace.json --env local.env --knowledge ../plugins/v5.0.0

@requires /utils/knowledge/compose
@requires /utils/knowledge/queries
@requires /utils/knowledge/schema

@module /utils/knowledge/workspace
*/
import { existsSync, readFileSync, realpathSync } from 'node:fs';
import { basename, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs, parseEnv } from 'node:util';
import {
  composeWorkspace,
  keyPattern,
  localeFindings,
  sourceFindings,
} from './compose.mjs';
import { connectionNames, queryRunner } from './queries.mjs';
import { buildSchema } from './schema.mjs';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));

/**
The label of a logged in user without roles. Anonymous access is not tested.
*/
export const NO_ROLES = 'no roles';

/**
@function loginRoles

@description
The roles of a logged in user, as /user/auth assigns them: every user has the
role *, and a dotted role includes its leading parts.

@param {Array<string>} roles The roles of the account, eg. ['uk.leeds'].
@returns {Array<string>} eg. ['*', 'uk', 'uk.leeds'].
*/
export const loginRoles = (roles) => [
  ...new Set([
    '*',
    ...roles.flatMap((role) =>
      role.split('.').map((_, i, parts) => parts.slice(0, i + 1).join('.')),
    ),
  ]),
];

/**
@function roleUsers

@description
The users to test. Without a list, one without roles, one for each
template scope, and one for each role a scope names, eg. uk.leeds, uk and leeds
for the scope uk.leeds. A nested scope is only granted by the joined role, while
a roles object is gated by the plain role. A listed user is a role, or roles
joined with +, eg. europe+analyst. The wildcard role * is granted to every user,
so neither it nor a scope which contains it is a user of its own.

@param {Array<string>} scopes The template scopes of the workspace.
@param {Array<string>} [roles] The users to test, eg. ['europe', 'a+b'].
@returns {Object<string,Object>} Users by label, the one without roles first.
*/
export function roleUsers(scopes, roles) {
  const labels =
    roles ??
    [...new Set(scopes.flatMap((scope) => [scope, ...scope.split('.')]))]
      .filter((role) => role && !role.split('.').includes('*'))
      .sort((a, b) => a.localeCompare(b));
  const users = { [NO_ROLES]: { roles: loginRoles([]) } };
  for (const label of labels)
    users[label] = { roles: loginRoles(label.split('+').filter(Boolean)) };
  return users;
}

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
Collect what each user gets and the results of their queries. A failed or
untested query repeats for each user and locale which gets its layer, so these
are grouped by their layer, place, template and message.

@param {Object} schema The strict schema from buildSchema.
@param {Array<string>} labels The users, in the order of the report.
@returns {Object} { visit, report } where visit takes a composed locale, the
label of its user and the results of queryRunner, and report returns
{ roles, queries }. roles is { [user]: { locales: { [locale]: [layer] },
passed, failed, untested } } with sorted names and the counts of the queries.
queries are the groups { status, layer, key, template, message, roles, count,
paths }, failed ones first; layer is null for a query of a locale.
*/
export function roleReporter(schema, labels) {
  const roles = Object.fromEntries(
    labels.map((label) => [
      label,
      { locales: {}, passed: 0, failed: 0, untested: 0 },
    ]),
  );
  const groups = new Map();
  const visit = (item, label, queries) => {
    if (item.error) return;
    const role = roles[label];
    role.locales[item.key] = item.layers.map(({ key }) => key).sort();
    for (const { def, layer = null, keys, ...query } of queries) {
      const { status, template, message } = query;
      role[status]++;
      if (status === 'passed') continue;
      // The value of the query's place picks the keys of a typed entry.
      const value =
        def === 'locale'
          ? item.locale
          : item.layers.find((entry) => entry.key === layer);
      const key = keyPattern(schema, [def, ...keys], value);
      const id = JSON.stringify([status, layer, key, template, message]);
      if (!groups.has(id))
        groups.set(id, {
          status,
          layer,
          key,
          template,
          message,
          roles: new Set(),
          places: new Set(),
        });
      const group = groups.get(id);
      group.roles.add(label);
      group.places.add(
        [`locales.${item.key}`, ...(layer ? ['layers', layer] : []), ...keys]
          .join('.')
          .replace(/\.(\d+)(?=\.|$)/g, '[$1]'),
      );
    }
  };
  const report = () => {
    for (const role of Object.values(roles))
      role.locales = Object.fromEntries(
        Object.entries(role.locales).sort(([a], [b]) => (a < b ? -1 : 1)),
      );
    const queries = [...groups.values()]
      .map(({ roles: users, places, ...group }) => ({
        ...group,
        roles: labels.filter((label) => users.has(label)),
        count: places.size,
        paths: [...places].slice(0, EXAMPLES),
      }))
      .sort(
        (a, b) =>
          a.status.localeCompare(b.status) ||
          String(a.layer).localeCompare(String(b.layer)) ||
          a.key.localeCompare(b.key) ||
          String(a.template).localeCompare(String(b.template)) ||
          a.message.localeCompare(b.message),
      );
    return { roles, queries };
  };
  return { visit, report };
}

/**
@function unreached

@description
The locales and layers of the admin composition which no tested user gets, eg. a layer gated by the role leeds in a locale with the role uk,
which needs a user with both roles. The layers of an unreached locale are not
listed.

@param {Array<Object>} locales The admin's locales as { key, layers }, with
the keys of their layers.
@param {Object} roles The roles of roleReporter.
@returns {Array<string>} Sorted paths, eg. ['locales.uk.layers.sites'].
*/
export function unreached(locales, roles) {
  const users = Object.values(roles);
  const paths = [];
  for (const { key, layers } of locales) {
    const entries = users.map((user) => user.locales[key]).filter(Boolean);
    if (!entries.length) {
      paths.push(`locales.${key}`);
      continue;
    }
    for (const layer of layers)
      if (!entries.some((entry) => entry.includes(layer)))
        paths.push(`locales.${key}.layers.${layer}`);
  }
  return paths.sort();
}

/**
@function checkWorkspace
@async

@description
Compose a workspace for an admin, which merges every role, and validate it
against the strict schema. Then compose it for a user without roles and for each
role, and run the queries of what each of them gets.

@param {Object} params
@property {string} params.file The workspace file.
@property {string} params.cwd The XYZ_CWD which file: sources resolve from.
@property {Object} [params.env] The environment; only SRC_*, LEGACY_ROLES and
the names of the DBS_* keys are used.
@property {Array<string>} [params.roles] The users to test, see roleUsers.
@property {Array<string>} [params.knowledge] Folders of further knowledge
bundles, eg. a plugin version folder, whose keys the schema adds.
@property {Object} [params.schema] The strict schema; built from this checkout
and params.knowledge by default.
@returns {Promise<Object>} { workspace, passed, findings, scopes, connections,
roles, queries, unreached }. passed is false with an error finding, a failed
query, or a user of params.roles who gets no locale. Without params.roles such a
user is no failure, as a role may only be used together with another.
*/
export async function checkWorkspace({
  file,
  cwd,
  env,
  roles,
  knowledge = [],
  schema,
}) {
  schema ??= buildSchema(ROOT, { strict: true, bundles: knowledge });
  const workspace = resolve(cwd, file);
  const groups = findingGroups();
  const locales = [];
  const connections = connectionNames(env);
  const run = queryRunner(connections);
  let reporter = roleReporter(schema, []);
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
      reporter = roleReporter(schema, Object.keys(users));
      return users;
    },
    visitUser: async (item, label, user) =>
      reporter.visit(
        item,
        label,
        item.error ? [] : await run(item, label, user),
      ),
  });
  groups.add(sourceFindings(err));
  const report = reporter.report();
  const findings = groups.list();
  return {
    workspace,
    passed:
      !findings.some(({ severity }) => severity === 'error') &&
      !report.queries.some(({ status }) => status === 'failed') &&
      !(roles ?? []).some((label) => !getsLocale(report.roles[label])),
    findings,
    scopes,
    connections,
    ...report,
    unreached: unreached(locales, report.roles),
  };
}

/** Whether a user gets any locale. */
const getsLocale = ({ locales }) => Object.keys(locales).length > 0;

const plural = (count, noun) => `${count} ${noun}${count === 1 ? '' : 's'}`;

/** The line of a user: what they get, and whether their queries pass. */
function roleLine(label, role, width) {
  const name = `  ${label.padEnd(width)}  `;
  if (!getsLocale(role)) return `${name}no locale`;
  const { locales, passed, failed, untested } = role;
  const layers = Object.values(locales).reduce((sum, l) => sum + l.length, 0);
  return [
    `${name}${failed ? `${failed} FAILED` : 'ok'}`,
    plural(Object.keys(locales).length, 'locale'),
    plural(layers, 'layer'),
    `${passed} queries passed`,
    ...(untested ? [`${untested} not tested`] : []),
  ].join(', ');
}

/** The users of a query group, or how many if they are many. */
function groupRoles(roles, users) {
  if (roles.length === users && users > 1) return 'every role which is tested';
  const more = roles.length - EXAMPLES;
  return `${roles.slice(0, EXAMPLES).join(', ')}${more > 0 ? ` and ${more} more` : ''}`;
}

/** The lines of the query groups with a status. */
const queryLines = (report, status) =>
  report.queries
    .filter((query) => query.status === status)
    .flatMap(({ layer, key, template, message, roles, count, paths }) => [
      `  ${layer ? `${layer}: ` : ''}${key}${template ? ` ${template}` : ''}: ${message}`,
      `      ${count > 1 ? `${count} places, eg. ` : ''}${paths[0]}`,
      `      for ${groupRoles(roles, Object.values(report.roles).filter(getsLocale).length)}`,
    ]);

/** The number of places of finding groups. */
const placesOf = (found) => found.reduce((sum, { count }) => sum + count, 0);

/** The missing knowledge: each key no concept documents on a line, by key. */
function undocumentedLines(found) {
  if (!found.length) return [];
  const sorted = [...found].sort((a, b) => a.key.localeCompare(b.key));
  const width = Math.max(...found.map(({ key }) => key.length));
  const digits = Math.max(...found.map(({ count }) => String(count).length));
  return [
    '',
    `Missing knowledge: ${plural(found.length, 'key')} which no concept documents`,
    '(key, number of places, first place)',
    ...sorted.map(
      ({ key, count, paths }) =>
        `  ${key.padEnd(width)}  ${String(count).padStart(digits)}  ${paths[0]}`,
    ),
  ];
}

/**
@function formatReport

@description
The report of checkWorkspace as text: the roles with the number of their
queries which pass, the failed and untested queries, what no tested user gets,
the keys which no concept documents, and the other grouped errors and warnings
with an example and the concept which owns each key.

@param {Object} report The result of checkWorkspace.
@returns {string}
*/
export function formatReport(report) {
  const lines = [
    `Workspace ${report.workspace}`,
    '',
    'Roles: what a logged in user with each role gets, and their queries',
  ];
  const roles = Object.entries(report.roles);
  const width = Math.max(...roles.map(([label]) => label.length));
  for (const [label, role] of roles) lines.push(roleLine(label, role, width));
  const sections = [
    ['Failed queries:', queryLines(report, 'failed')],
    ['Queries not tested:', queryLines(report, 'untested')],
    [
      'Not reached by these users; add a user with --roles, eg. a+b:',
      report.unreached.map((path) => `  ${path}`),
    ],
  ];
  for (const [title, section] of sections)
    if (section.length) lines.push('', title, ...section);
  if (!report.connections.length)
    lines.push('', 'The dbs of the queries is not checked: no DBS_* keys.');
  const undocumented = report.findings.filter(
    ({ rule }) => rule === 'undocumented',
  );
  lines.push(...undocumentedLines(undocumented));
  for (const severity of ['error', 'warning']) {
    const found = report.findings.filter(
      (f) => f.severity === severity && f.rule !== 'undocumented',
    );
    const noun =
      severity === 'error' && undocumented.length ? 'other error' : severity;
    lines.push(
      '',
      `${plural(found.length, noun)} in ${plural(placesOf(found), 'place')}`,
    );
    for (const { key, message, rule, concept, count, paths } of found) {
      lines.push(
        `  ${key}: ${message} [${rule}]${concept ? ` (${concept})` : ''}`,
        `      ${count > 1 ? `${count} places, eg. ` : ''}${paths[0]}`,
      );
    }
  }
  lines.push('', `Template scopes: ${report.scopes.join(', ') || 'none'}`);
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
      knowledge: { type: 'string', multiple: true },
      json: { type: 'boolean' },
    },
  });
  // pnpm runs a script in the package root; paths are the caller's.
  const base = process.env.INIT_CWD ?? process.cwd();
  if (positionals.length !== 1) {
    console.error(
      'Usage: pnpm workspace:check <workspace.json> [--env <file>] [--cwd <dir>] [--roles <role[+role]>,...] [--knowledge <dir>]... [--json]',
    );
    process.exit(2);
  }
  const file = resolve(base, positionals[0]);
  const envFile = values.env && resolve(base, values.env);
  const knowledge = (values.knowledge ?? []).map((dir) => {
    const path = resolve(base, dir);
    // The knowledge folder itself, or the folder which holds it.
    return basename(path) === 'knowledge' ? dirname(path) : path;
  });
  for (const path of [
    file,
    envFile,
    ...knowledge.map((dir) => resolve(dir, 'knowledge')),
  ].filter(Boolean))
    if (!existsSync(path)) {
      console.error(`Not found: ${path}`);
      process.exit(2);
    }
  const report = await checkWorkspace({
    file,
    cwd: values.cwd ? resolve(base, values.cwd) : dirname(envFile ?? file),
    env: envFile ? parseEnv(readFileSync(envFile, 'utf8')) : {},
    roles: values.roles?.flatMap((value) => value.split(',')).filter(Boolean),
    knowledge,
  });
  console.log(
    values.json ? JSON.stringify(report, null, 2) : formatReport(report),
  );
  if (!report.passed) process.exitCode = 1;
}

if (
  process.argv[1] &&
  realpathSync(resolve(process.argv[1])) ===
    realpathSync(fileURLToPath(import.meta.url))
)
  await main();
