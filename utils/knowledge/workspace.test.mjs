import { spawnSync } from 'node:child_process';
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseEnv } from 'node:util';
import { afterEach, describe, expect, it } from 'vitest';
import { conceptAt, deprecatedFindings, keyPattern } from './compose.mjs';
import { buildSchema } from './schema.mjs';
import {
  checkWorkspace,
  findingGroups,
  formatReport,
  roleUsers,
} from './workspace.mjs';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const STRICT = buildSchema(ROOT, { strict: true });

/** A deployment shaped fixture: ${CLIENT} and ${TEMPLATES} sources. */
const FIXTURE = fileURLToPath(
  new URL('./fixtures/deployment/', import.meta.url),
);
const WORKSPACE = `${FIXTURE}client/workspace.json`;
const ENV = parseEnv(readFileSync(`${FIXTURE}deployment.env`, 'utf8'));

const REMOTE = 'https://example.invalid/layers/remote.json';
const OFFLINE = `remote source not fetched offline: ${REMOTE}`;

const dirs = [];

afterEach(() => {
  for (const dir of dirs.splice(0))
    rmSync(dir, { recursive: true, force: true });
});

/** Check a workspace written to a temporary folder, with more files by name. */
async function check(workspace, { files = {}, ...options } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'xyz-workspace-'));
  dirs.push(dir);
  for (const [name, text] of Object.entries(files))
    writeFileSync(join(dir, name), text);
  writeFileSync(join(dir, 'workspace.json'), JSON.stringify(workspace));
  return checkWorkspace({
    file: 'workspace.json',
    cwd: dir,
    schema: STRICT,
    ...options,
  });
}

/** A layer which meets the strict requirements. */
const LAYER = {
  format: 'wkt',
  table: 'public.points',
  geom: 'geom',
  qID: 'id',
  srid: '4326',
};

describe('roleUsers:', () => {
  it('reports a user without roles, each scope and each role the scopes name', () => {
    expect(roleUsers(['*', 'uk', 'uk.*', 'uk.leeds', 'europe'])).toEqual({
      'no roles': { roles: ['*'] },
      europe: { roles: ['*', 'europe'] },
      leeds: { roles: ['*', 'leeds'] },
      uk: { roles: ['*', 'uk'] },
      'uk.leeds': { roles: ['*', 'uk', 'uk.leeds'] },
    });
  });

  it('reports the listed users, with roles joined by +', () => {
    expect(roleUsers(['uk'], ['europe', 'uk+leeds'])).toEqual({
      'no roles': { roles: ['*'] },
      europe: { roles: ['*', 'europe'] },
      'uk+leeds': { roles: ['*', 'uk', 'leeds'] },
    });
  });
});

describe('conceptAt:', () => {
  it('finds the concept of a key through references and items', () => {
    expect(conceptAt(STRICT, 'layer.style.default.icon.svg')).toBe(
      'knowledge/workspace/layer/style/icons.md',
    );
    expect(conceptAt(STRICT, 'layer.infoj[3].field')).toMatch(
      /^knowledge\/workspace\/location\//,
    );
  });

  it('returns null for an undocumented key', () => {
    expect(conceptAt(STRICT, 'layer.declutter')).toBeNull();
  });
});

describe('keyPattern:', () => {
  it('replaces the names of map entries, and keeps undocumented keys', () => {
    const pattern = (...keys) => keyPattern(STRICT, ['layer', ...keys]);
    expect(pattern('style', 'themes', 'Pop: 2020', 'bogus')).toBe(
      'layer.style.themes.*.bogus',
    );
    expect(pattern('infoj', '[]', 'field')).toBe('layer.infoj[].field');
    expect(pattern('declutter', 'a')).toBe('layer.declutter.a');
  });
});

describe('findingGroups:', () => {
  it('groups by key and message, errors first, then by count', () => {
    const { add, list } = findingGroups();
    const found = (severity, key, path) => ({
      severity,
      rule: 'undocumented',
      key,
      path,
      message: 'm',
      concept: null,
    });
    add([found('warning', 'layer.w', 'w'), found('error', 'layer.b', 'b')]);
    for (let i = 0; i < 7; i++) add([found('error', 'layer.a', `a${i}`)]);
    const group = { rule: 'undocumented', message: 'm', concept: null };
    expect(list()).toEqual([
      {
        ...group,
        severity: 'error',
        key: 'layer.a',
        count: 7,
        paths: ['a0', 'a1', 'a2', 'a3', 'a4'],
      },
      { ...group, severity: 'error', key: 'layer.b', count: 1, paths: ['b'] },
      { ...group, severity: 'warning', key: 'layer.w', count: 1, paths: ['w'] },
    ]);
  });
});

describe('deprecatedFindings:', () => {
  it('finds deprecated keys with their successor', () => {
    expect(
      deprecatedFindings(
        STRICT,
        { style: { default: { icon: [{ svg: 'a.svg' }] } } },
        'layer',
      ),
    ).toEqual([
      {
        path: 'layer.style.default.icon[0].svg',
        keys: ['layer', 'style', 'default', 'icon', '[]', 'svg'],
        replacement: 'style.icon.url',
        concept: 'knowledge/workspace/layer/style/icons.md',
      },
    ]);
  });
});

describe('checkWorkspace:', () => {
  it('reports the composed fixture deployment', async () => {
    const report = await checkWorkspace({
      file: WORKSPACE,
      cwd: FIXTURE,
      env: ENV,
      schema: STRICT,
    });
    const icons = 'knowledge/workspace/layer/style/icons.md';
    const view = 'knowledge/workspace/locale/view.md';
    expect(report.findings).toEqual([
      {
        severity: 'error',
        rule: 'compose',
        key: 'layer',
        message: `not composed: ${OFFLINE}`,
        concept: null,
        count: 2,
        paths: ['locales.uk.layers.remote', 'locales.uk,london.layers.remote'],
      },
      {
        severity: 'error',
        rule: 'undocumented',
        key: 'layer.declutter',
        message: 'not allowed; no concept documents it',
        concept: null,
        count: 1,
        paths: ['locales.admin.layers.countries.declutter'],
      },
      {
        severity: 'error',
        rule: 'source',
        key: 'source',
        message: `${REMOTE}: ${OFFLINE}`,
        concept: null,
        count: 1,
        paths: ['source'],
      },
      {
        severity: 'warning',
        rule: 'deprecated',
        key: 'layer.style.default.icon.svg',
        message: 'deprecated; use style.icon.url',
        concept: icons,
        count: 2,
        paths: ['uk', 'uk,london'].map(
          (locale) =>
            `locales.${locale}.layers.retail_points.style.default.icon.svg`,
        ),
      },
      {
        severity: 'warning',
        rule: 'deprecated',
        key: 'locale.svg_templates',
        message: 'deprecated; use locale.svgTemplates',
        concept: view,
        count: 2,
        paths: ['locales.uk.svg_templates', 'locales.uk,london.svg_templates'],
      },
    ]);
    expect(report.scopes).toEqual([
      '*',
      'admin',
      'analyst',
      'editor',
      'europe',
      'scotland',
      'scotland.glasgow',
      'scotland.glasgow.editor',
    ]);
    // The layer needs the scope of its locale and the plain role editor.
    expect(report.unreached).toEqual([
      'locales.scotland,glasgow.layers.countries_edit',
      'locales.scotland.layers.countries_edit',
    ]);
  });

  it('reports what each role gets, and tests its queries', async () => {
    const { passed, roles, queries } = await checkWorkspace({
      file: WORKSPACE,
      cwd: FIXTURE,
      env: ENV,
      schema: STRICT,
    });
    const uk = (...layers) => ({ uk: layers, 'uk,london': layers });
    const open = uk('retail_points');
    const scotland = { scotland: ['countries'] };
    const glasgow = {
      ...scotland,
      // The nested locale is only granted by the joined scope.
      'scotland,glasgow': ['countries', 'glasgow_countries'],
    };
    const locales = Object.fromEntries(
      Object.entries(roles).map(([label, role]) => [label, role.locales]),
    );
    expect(locales).toEqual({
      'no roles': open,
      admin: { admin: ['countries'], ...open },
      analyst: open,
      editor: open,
      // A layer with a role object is gated by that role.
      europe: uk('countries', 'retail_points'),
      glasgow: open,
      scotland: { ...scotland, ...open },
      'scotland.glasgow': { ...glasgow, ...open },
      'scotland.glasgow.editor': { ...glasgow, ...open },
    });
    // Sorted, not in the order of the workspace.
    expect(Object.keys(roles.admin.locales)).toEqual([
      'admin',
      'uk',
      'uk,london',
    ]);
    // Data, location and count of retail_points in both locales; the
    // template of sizes is only granted to the analyst.
    expect(roles.analyst).toMatchObject({ passed: 8, failed: 0, untested: 2 });
    expect(roles.editor).toMatchObject({ passed: 6, failed: 2, untested: 2 });
    expect(passed).toBe(false);
    expect(queries).toEqual([
      {
        status: 'failed',
        layer: 'retail_points',
        key: 'layer.dataviews.*.query',
        template: 'store_sizes',
        message: expect.stringContaining('required accessRoles: analyst'),
        roles: Object.keys(roles).filter((role) => role !== 'analyst'),
        count: 2,
        paths: ['uk', 'uk,london'].map(
          (locale) =>
            `locales.${locale}.layers.retail_points.dataviews.sizes.query`,
        ),
      },
      expect.objectContaining({
        status: 'untested',
        template: 'store_module',
        message: 'module, its SQL is not built',
        roles: Object.keys(roles),
      }),
    ]);
  });

  it('gives a user the roles of a login', async () => {
    const layer = (roles) => ({ ...LAYER, roles });
    const { roles } = await check({
      dbs: 'DEVDB',
      locales: {
        uk: {
          name: 'UK',
          layers: {
            // A role object for every logged in user.
            all: layer({ '*': { display: true } }),
            // The leading part of uk.leeds is a role of its own.
            part: layer({ uk: true }),
            nested: layer({ 'uk.leeds': true }),
          },
        },
      },
    });
    expect(roles['no roles'].locales.uk).toEqual(['all']);
    expect(roles.uk.locales.uk).toEqual(['all', 'part']);
    expect(roles['uk.leeds'].locales.uk).toEqual(['all', 'nested', 'part']);
  });

  it('fails for a listed role which gets no locale', async () => {
    const workspace = {
      dbs: 'DEVDB',
      locales: { uk: { name: 'UK', role: 'uk', layers: { a: LAYER } } },
    };
    const derived = await check(workspace);
    expect(derived.passed).toBe(true);
    expect(derived.roles['no roles'].locales).toEqual({});
    expect((await check(workspace, { roles: ['uk'] })).passed).toBe(true);
    const listed = await check(workspace, { roles: ['uk', 'typo'] });
    expect(listed.passed).toBe(false);
    expect(formatReport(listed)).toContain('  typo      no locale');
  });

  it('reaches a layer with a user who has its scope and role', async () => {
    const { unreached } = await checkWorkspace({
      file: WORKSPACE,
      cwd: FIXTURE,
      env: ENV,
      roles: ['scotland.glasgow+editor'],
      schema: STRICT,
    });
    expect(unreached).toEqual([
      'locales.admin',
      'locales.uk,london.layers.countries',
      'locales.uk.layers.countries',
    ]);
  });

  it('grants a nested scope by its separate roles with LEGACY_ROLES', async () => {
    const options = {
      file: WORKSPACE,
      cwd: FIXTURE,
      roles: ['scotland+glasgow'],
      schema: STRICT,
    };
    const locales = async (env) =>
      Object.keys(
        (await checkWorkspace({ ...options, env })).roles['scotland+glasgow']
          .locales,
      );
    expect(await locales(ENV)).not.toContain('scotland,glasgow');
    expect(await locales({ ...ENV, LEGACY_ROLES: 'true' })).toContain(
      'scotland,glasgow',
    );
  });

  it('does not run a module template which a layer merges', async () => {
    globalThis.moduleRan = false;
    const { findings } = await check(
      {
        dbs: 'DEVDB',
        templates: { m: { src: 'file:./m.js', module: true } },
        locales: {
          uk: { name: 'UK', layers: { a: { ...LAYER, templates: ['m'] } } },
        },
      },
      {
        files: {
          'm.js': 'globalThis.moduleRan = true; export default () => "";',
        },
      },
    );
    expect(globalThis.moduleRan).toBe(false);
    delete globalThis.moduleRan;
    expect(findings).toEqual([
      {
        severity: 'error',
        rule: 'xyz',
        key: 'locale',
        count: 1,
        paths: ['locales.uk'],
        message: expect.stringMatching(/^module template not imported/),
        concept: null,
      },
    ]);
  });

  it('finds the rule and concept of keys which contain a colon or dot', async () => {
    const themes = {
      'Pop: 2020': { type: 'basic', bogus: 1 },
      'v1.2': { type: 5 },
    };
    const { findings } = await check({
      dbs: 'DEVDB',
      locales: {
        uk: { name: 'UK', layers: { a: { ...LAYER, style: { themes } } } },
      },
    });
    const path = 'locales.uk.layers.a.style.themes';
    expect(findings).toEqual([
      expect.objectContaining({
        rule: 'undocumented',
        key: 'layer.style.themes.*.bogus',
        paths: [`${path}.Pop: 2020.bogus`],
        message: 'not allowed; no concept documents it',
      }),
      expect.objectContaining({
        rule: 'schema',
        key: 'layer.style.themes.*.type',
        paths: [`${path}.v1.2.type`],
        concept: 'knowledge/workspace/layer/style/themes.md',
      }),
    ]);
  });

  it('names the SRC_* key of a source which is not mapped', async () => {
    const { findings } = await checkWorkspace({
      file: WORKSPACE,
      cwd: FIXTURE,
      env: { SRC_CLIENT: ENV.SRC_CLIENT },
      roles: [],
      schema: STRICT,
    });
    expect(
      findings.filter((finding) => finding.message.includes('${TEMPLATES}')),
    ).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          rule: 'source',
          message: expect.stringMatching(/set SRC_TEMPLATES in the env file$/),
        }),
        expect.objectContaining({
          rule: 'compose',
          paths: expect.arrayContaining(['locales.uk.layers.countries']),
        }),
      ]),
    );
  });

  it('formats the report as text', async () => {
    const text = formatReport(
      await checkWorkspace({
        file: WORKSPACE,
        cwd: FIXTURE,
        env: ENV,
        roles: ['europe'],
        schema: STRICT,
      }),
    );
    expect(text).toContain(
      `Missing knowledge: 1 key which no concept documents
(key, number of places, first place)
  layer.declutter  1  locales.admin.layers.countries.declutter
`,
    );
    expect(text).not.toContain('no concept documents it');
    expect(text).toContain('2 other errors in 3 places');
    expect(text).toContain(
      `  layer.style.default.icon.svg: deprecated; use style.icon.url [deprecated] (knowledge/workspace/layer/style/icons.md)
      2 places, eg. locales.uk.layers.retail_points.style.default.icon.svg`,
    );
    expect(text).toContain('Template scopes: *, admin, analyst, editor');
    expect(text).toContain('Not reached by these users');
    expect(text).toContain('  locales.scotland\n');
    expect(text).toContain(
      '  europe    2 FAILED, 2 locales, 4 layers, 10 queries passed, 2 not tested',
    );
    expect(text).toMatch(
      /Failed queries:\n {2}retail_points: layer\.dataviews\.\*\.query store_sizes: .*\n {6}2 places, eg\. .*\n {6}for every role which is tested\n/,
    );
  });
});

/** A plugin bundle in a temporary version folder, which documents locale.myplugin. */
function pluginBundle() {
  const dir = mkdtempSync(join(tmpdir(), 'xyz-plugins-'));
  dirs.push(dir);
  mkdirSync(join(dir, 'knowledge'));
  writeFileSync(
    join(dir, 'knowledge/myplugin.md'),
    `---
type: Plugin
title: myplugin
description: A plugin.
x-xyz-keys:
  - { key: locale.myplugin, type: boolean }
---
# myplugin
`,
  );
  return dir;
}

describe('workspace:check with a plugin bundle:', () => {
  const workspace = (myplugin) => ({
    dbs: 'DEVDB',
    locales: { uk: { name: 'UK', myplugin, layers: { a: LAYER } } },
  });

  it('reports a plugin key as undocumented without the bundle', async () => {
    const report = await check(workspace(true));
    expect(report.passed).toBe(false);
    expect(report.findings).toMatchObject([
      { rule: 'undocumented', key: 'locale.myplugin' },
    ]);
  });

  it('validates a plugin key against the concept of the bundle', async () => {
    const knowledge = [pluginBundle()];
    const passed = await check(workspace(true), {
      knowledge,
      schema: undefined,
    });
    expect(passed.passed).toBe(true);
    expect(passed.findings).toEqual([]);
    const failed = await check(workspace('yes'), {
      knowledge,
      schema: undefined,
    });
    expect(failed.findings).toMatchObject([
      {
        rule: 'schema',
        key: 'locale.myplugin',
        concept: expect.stringMatching(/knowledge\/myplugin\.md$/),
      },
    ]);
  });
});

describe('workspace:check command:', () => {
  it('runs from a checkout behind a link', () => {
    const dir = mkdtempSync(join(tmpdir(), 'xyz-workspace-'));
    const link = join(dir, 'xyz');
    // A junction needs no privileges on Windows; other platforms ignore it.
    symlinkSync(ROOT, link, 'junction');
    try {
      const result = spawnSync(
        process.execPath,
        [join(link, 'utils/knowledge/workspace.mjs')],
        { encoding: 'utf8' },
      );
      expect(result.stderr).toMatch(/^Usage: /);
      expect(result.status).toBe(2);
    } finally {
      // Only the link is removed, not the checkout it leads to.
      unlinkSync(link);
      rmSync(dir, { recursive: true });
    }
  });

  it('prints JSON and exits with 1 on errors', () => {
    const result = spawnSync(
      process.execPath,
      [
        'utils/knowledge/workspace.mjs',
        'client/workspace.json',
        '--env',
        'deployment.env',
        '--roles',
        'europe',
        '--json',
      ],
      {
        cwd: ROOT,
        encoding: 'utf8',
        // Paths are relative to the directory the command was started from.
        env: { ...process.env, INIT_CWD: FIXTURE },
      },
    );
    expect(result.status).toBe(1);
    const report = JSON.parse(result.stdout);
    expect(Object.keys(report.roles)).toEqual(['no roles', 'europe']);
    expect(report.findings.filter((f) => f.severity === 'error')).toHaveLength(
      3,
    );
  });

  it('adds the keys of the knowledge folder of a plugin bundle', () => {
    const bundle = pluginBundle();
    const dir = mkdtempSync(join(tmpdir(), 'xyz-workspace-'));
    dirs.push(dir);
    writeFileSync(
      join(dir, 'workspace.json'),
      JSON.stringify({
        dbs: 'DEVDB',
        locales: { uk: { name: 'UK', myplugin: true, layers: { a: LAYER } } },
      }),
    );
    const run = (...args) =>
      spawnSync(
        process.execPath,
        [
          join(ROOT, 'utils/knowledge/workspace.mjs'),
          'workspace.json',
          ...args,
        ],
        { cwd: dir, encoding: 'utf8', env: { ...process.env, INIT_CWD: dir } },
      );
    expect(run().stdout).toContain('locale.myplugin');
    // The version folder, or its knowledge folder.
    for (const knowledge of [bundle, join(bundle, 'knowledge')]) {
      const result = run('--knowledge', knowledge);
      expect(result.stdout).not.toContain('locale.myplugin');
      expect(result.status).toBe(0);
    }
    const missing = run('--knowledge', dir);
    expect(missing.stderr).toMatch(/^Not found: /);
    expect(missing.status).toBe(2);
  });
});
