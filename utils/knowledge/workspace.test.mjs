import { spawnSync } from 'node:child_process';
import {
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
  keyChanges,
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

describe('keyChanges:', () => {
  it('lists added, removed and changed leaf paths in order', () => {
    expect(
      keyChanges(
        { name: 'a', infoj: [{ field: 'x' }], filter: { a: 1 } },
        { name: 'b', infoj: [{ field: 'x' }, { field: 'y' }], style: {} },
      ),
    ).toEqual(['- filter.a', '+ infoj[1].field', '~ name', '+ style']);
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

  it('reports what a user without roles and each role get', async () => {
    const { roles } = await checkWorkspace({
      file: WORKSPACE,
      cwd: FIXTURE,
      env: ENV,
      schema: STRICT,
    });
    const scotland = { keys: true, layers: { countries: true } };
    // The nested locale is only granted by the joined scope.
    const glasgow = {
      scotland,
      'scotland,glasgow': {
        keys: true,
        layers: { countries: true, glasgow_countries: true },
      },
    };
    const uk = (layers) => ({
      uk: { keys: [], layers },
      'uk,london': { keys: [], layers },
    });
    expect(roles).toEqual({
      'no roles': uk({ retail_points: [] }),
      // The admin locale is gated by its role; countries in uk by europe.
      admin: {
        ...uk({ retail_points: [] }),
        admin: { keys: true, layers: { countries: true } },
      },
      // The role object of analyst adds an infoj entry.
      analyst: uk({
        retail_points: ['+ infoj[1].field', '+ infoj[1].title'],
      }),
      // A layer with a role object is gated by that role.
      europe: uk({ countries: true, retail_points: [] }),
      editor: uk({ retail_points: [] }),
      glasgow: uk({ retail_points: [] }),
      scotland: { ...uk({ retail_points: [] }), scotland },
      'scotland.glasgow': { ...uk({ retail_points: [] }), ...glasgow },
      'scotland.glasgow.editor': { ...uk({ retail_points: [] }), ...glasgow },
    });
    // Sorted, not in the order of the workspace.
    expect(Object.keys(roles.admin)).toEqual(['admin', 'uk', 'uk,london']);
  });

  it('gives a user the roles of a login', async () => {
    const layer = (roles) => ({ ...LAYER, roles });
    const report = await check({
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
    const layers = (user) => report.roles[user].uk.layers;
    expect(layers('no roles')).toEqual({ all: [] });
    expect(layers('uk')).toEqual({ all: [], part: true });
    expect(layers('uk.leeds')).toEqual({ all: [], nested: true, part: true });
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
        (await checkWorkspace({ ...options, env })).roles['scotland+glasgow'],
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
    expect(text).toContain('3 errors in 4 places');
    expect(text).toContain(
      `  layer.style.default.icon.svg: deprecated; use style.icon.url [deprecated] (knowledge/workspace/layer/style/icons.md)
      2 places, eg. locales.uk.layers.retail_points.style.default.icon.svg`,
    );
    expect(text).toContain('Template scopes: *, admin, analyst, editor');
    expect(text).toContain('Not reached by these users');
    expect(text).toContain('  locales.scotland\n');
    expect(text).toContain('      countries (role only)');
  });
});

describe('formatReport:', () => {
  const text = (roles) =>
    formatReport({
      workspace: 'w',
      findings: [],
      scopes: [],
      unreached: [],
      roles,
    });
  const uk = (layers, keys = []) => ({ uk: { keys, layers } });

  it('lists only what a role changes', () => {
    const report = text({
      'no roles': uk({ a: [], b: [] }),
      same: uk({ a: [], b: [] }),
      changed: uk({ a: ['+ filter'], b: [] }),
    });
    expect(report).toContain('  same\n    same as no roles\n');
    expect(report).toMatch(/ {2}changed\n {4}uk\n {6}a\n {10}\+ filter$/);
  });

  it('lists what a role loses', () => {
    const report = text({
      'no roles': { ...uk({ a: [], b: [] }), other: { keys: [], layers: {} } },
      less: uk({ a: [] }),
    });
    expect(report).toMatch(
      / {2}less\n {4}uk\n {6}b \(not with this role\)\n {4}other \(not with this role\)$/,
    );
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
});
