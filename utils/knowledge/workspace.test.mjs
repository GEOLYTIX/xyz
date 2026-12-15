import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { conceptAt, deprecatedFindings } from './compose.mjs';
import { buildSchema } from './schema.mjs';
import {
  checkWorkspace,
  formatReport,
  keyChanges,
  parseEnv,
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

describe('parseEnv:', () => {
  it('reads keys, quoted values and comments', () => {
    expect(
      parseEnv(
        [
          '# comment',
          'SRC_A=file:./a',
          'export SRC_B = "file:./b # not a comment"',
          "SRC_C='c'",
          'SRC_D=file:./d # comment',
          '',
          'not a line',
        ].join('\r\n'),
      ),
    ).toEqual({
      SRC_A: 'file:./a',
      SRC_B: 'file:./b # not a comment',
      SRC_C: 'c',
      SRC_D: 'file:./d',
    });
  });
});

describe('roleUsers:', () => {
  it('reports anonymous and each role the scopes name', () => {
    expect(roleUsers(['*', 'uk', 'uk.leeds', 'europe'])).toEqual({
      anonymous: undefined,
      europe: { roles: ['europe'] },
      leeds: { roles: ['leeds'] },
      uk: { roles: ['uk'] },
    });
  });

  it('reports the listed users, with roles joined by +', () => {
    expect(roleUsers(['uk'], ['europe', 'uk+leeds'])).toEqual({
      anonymous: undefined,
      europe: { roles: ['europe'] },
      'uk+leeds': { roles: ['uk', 'leeds'] },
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
        rule: 'source',
        path: 'source',
        message: `${REMOTE}: ${OFFLINE}`,
        concept: null,
      },
      ...['uk', 'uk,london'].flatMap((locale) => [
        {
          severity: 'warning',
          rule: 'deprecated',
          path: `locales.${locale}.svg_templates`,
          message: 'deprecated; use locale.svgTemplates',
          concept: view,
        },
        {
          severity: 'error',
          rule: 'compose',
          path: `locales.${locale}.layers.remote`,
          message: `not composed: ${OFFLINE}`,
          concept: null,
        },
        {
          severity: 'warning',
          rule: 'deprecated',
          path: `locales.${locale}.layers.retail_points.style.default.icon.svg`,
          message: 'deprecated; use style.icon.url',
          concept: icons,
        },
      ]),
      {
        severity: 'error',
        rule: 'undocumented',
        path: 'locales.admin.layers.countries.declutter',
        message: 'not allowed; no concept documents it',
        concept: null,
      },
    ]);
    expect(report.scopes).toEqual(['*', 'admin', 'analyst', 'europe']);
  });

  it('reports what anonymous users and each role get', async () => {
    const { roles } = await checkWorkspace({
      file: WORKSPACE,
      cwd: FIXTURE,
      env: ENV,
      schema: STRICT,
    });
    const uk = (layers) => ({
      uk: { keys: [], layers },
      'uk,london': { keys: [], layers },
    });
    expect(roles).toEqual({
      anonymous: uk({ retail_points: [] }),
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
    });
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
          path: 'locales.uk.layers.countries',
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
    expect(text).toContain('4 errors');
    expect(text).toContain(
      `locales.uk.layers.retail_points.style.default.icon.svg: deprecated; use style.icon.url [deprecated] (knowledge/workspace/layer/style/icons.md)`,
    );
    expect(text).toContain('Template scopes: *, admin, analyst, europe');
    expect(text).toContain('      countries (not anonymous)');
  });
});

describe('workspace:check command:', () => {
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
    expect(Object.keys(report.roles)).toEqual(['anonymous', 'europe']);
    expect(report.findings.filter((f) => f.severity === 'error')).toHaveLength(
      4,
    );
  });
});
