import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';
import {
  checkComposed,
  composeFile,
  conceptAt,
  deprecatedFindings,
  keyPattern,
  validateComposed,
} from './compose.mjs';
import { buildSchema, validateWorkspace } from './schema.mjs';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const STRICT = buildSchema(ROOT, { strict: true });

const dirs = [];

afterEach(() => {
  for (const dir of dirs.splice(0))
    rmSync(dir, { recursive: true, force: true });
});

/** A layer which meets the strict requirements. */
const LAYER = {
  name: 'Points',
  format: 'wkt',
  dbs: 'DEVDB',
  table: 'public.points',
  geom: 'geom',
  qID: 'id',
  srid: '4326',
};

/**
Write a workspace whose layer `a` merges the template file `layer.json`, with
more workspace templates, and return the validation of the composed workspace.
*/
async function composed(
  template,
  layer = { template: 'base' },
  templates = {},
) {
  const dir = mkdtempSync(join(tmpdir(), 'xyz-compose-'));
  dirs.push(dir);
  writeFileSync(join(dir, 'layer.json'), JSON.stringify(template));
  writeFileSync(
    join(dir, 'workspace.json'),
    JSON.stringify({
      templates: { base: { src: 'file:./layer.json' }, ...templates },
      locales: { uk: { name: 'UK', layers: { a: layer } } },
    }),
  );
  return validateComposed(STRICT, await composeFile('workspace.json', dir));
}

describe('validateComposed:', () => {
  it('passes a layer which a template completes', async () => {
    const { format, ...partial } = LAYER;
    // Before composition the layer has no format; the template adds it.
    expect(
      await composed({ format }, { template: 'base', ...partial }),
    ).toEqual({ errors: [], warnings: [] });
  });

  it('fails a layer which is incomplete after composition', async () => {
    const { format, ...partial } = LAYER;
    expect((await composed(partial)).errors).toEqual([
      'locales.uk.layers.a: missing format',
    ]);
  });

  it('skips the format check on a layer without a format', async () => {
    const { format, ...partial } = LAYER;
    // The missing format is the error; keys limited by format do not warn.
    expect(await composed({ ...partial, fade: true })).toEqual({
      errors: ['locales.uk.layers.a: missing format'],
      warnings: [],
    });
  });

  it('fails an invalid value from a template', async () => {
    const { errors } = await composed({ ...LAYER, format: 5 });
    expect(errors).toEqual([
      'locales.uk.layers.a.format: expected string, got integer',
    ]);
  });

  it('fails an undocumented key from a template', async () => {
    const { errors } = await composed({ ...LAYER, colour: 'red' });
    expect(errors).toEqual([
      'locales.uk.layers.a.colour: not allowed; no concept documents it',
    ]);
  });

  it('fails a key which needs a sibling the template lacks', async () => {
    const { geom, ...layer } = LAYER;
    const { errors } = await composed({ ...layer, draw: { point: true } });
    expect(errors).toEqual([
      'locales.uk.layers.a: missing geom (required when draw is set)',
    ]);
  });

  it('fails a nested key which the template does not supply', async () => {
    // Before composition the theme is below a layer with a template, which
    // exempts it from requirements whether or not the template supplies them.
    const { errors } = await composed(LAYER, {
      template: 'base',
      style: { theme: { field: 'type' } },
    });
    expect(errors).toEqual(['locales.uk.layers.a.style.theme: missing type']);
  });

  it('fails a layer whose template source is missing', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'xyz-compose-'));
    dirs.push(dir);
    writeFileSync(
      join(dir, 'workspace.json'),
      JSON.stringify({
        templates: { base: { src: 'file:./missing.json' } },
        locales: { uk: { name: 'UK', layers: { a: { template: 'base' } } } },
      }),
    );
    const { errors } = validateComposed(
      STRICT,
      await composeFile('workspace.json', dir),
    );
    expect(errors.length).toBeGreaterThan(0);
    expect(errors.join('\n')).toMatch(/missing\.json/);
  });
});

describe('composeFile:', () => {
  const previous = globalThis.xyzEnv;
  afterEach(() => {
    globalThis.xyzEnv = previous;
  });

  it('composes offline, with only its own environment', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'xyz-compose-'));
    dirs.push(dir);
    writeFileSync(join(dir, 'custom.json'), JSON.stringify({ extra: LAYER }));
    writeFileSync(
      join(dir, 'workspace.json'),
      JSON.stringify({
        templates: { base: { src: 'https://example.invalid/layer.json' } },
        locales: {
          uk: {
            name: 'UK',
            layers: { a: { template: 'base' }, b: { template: 'extra' } },
          },
        },
      }),
    );
    // A developer's environment, which composition does not load.
    globalThis.xyzEnv = { CUSTOM_TEMPLATES: 'file:./custom.json' };
    const { fetch } = globalThis;
    const { locales, err } = await composeFile('workspace.json', dir);
    // The remote source is not requested.
    const offline =
      'remote source not fetched offline: https://example.invalid/layer.json';
    expect(err).toEqual([`https://example.invalid/layer.json: ${offline}`]);
    expect(locales[0].missing).toEqual([
      { key: 'a', error: offline },
      { key: 'b', error: 'Template: extra not found.' },
    ]);
    // The environment and fetch are restored.
    expect(globalThis.xyzEnv).toEqual({
      CUSTOM_TEMPLATES: 'file:./custom.json',
    });
    expect(globalThis.fetch).toBe(fetch);
  });
});

/**
A template is a fragment of any kind, so the schemas leave its contents open;
the composed object which it is merged into is checked instead.
*/
describe('validateComposed with template shapes:', () => {
  const { format, table, ...rest } = LAYER;

  it('passes a layer composed from a templates array and inline templates', async () => {
    expect(
      await composed(
        rest,
        {
          template: 'base',
          templates: ['source', { format }],
          infoj: [{ field: 'name' }],
        },
        { source: { table } },
      ),
    ).toEqual({ errors: [], warnings: [] });
    // An inline template object with a src, instead of a template key.
    expect(
      await composed(LAYER, {
        template: { key: 'inline', src: 'file:./layer.json' },
      }),
    ).toEqual({ errors: [], warnings: [] });
  });

  it('passes a dataview query template with query parameters', async () => {
    expect(
      await composed(
        LAYER,
        {
          template: 'base',
          dataviews: {
            continents: {
              dataview: 'Json',
              query: 'population',
              queryparams: { table: true },
            },
          },
        },
        { population: { template: 'SELECT count(*) FROM ${table}' } },
      ),
    ).toEqual({ errors: [], warnings: [] });
  });

  it('registers an inline query template which a sibling names', async () => {
    const entry = {
      field: 'name',
      template: { key: 'name_query', template: 'SELECT 1' },
    };
    expect(
      await composed(LAYER, {
        template: 'base',
        infoj: [{ ...entry, query: 'name_query' }],
      }),
    ).toEqual({ errors: [], warnings: [] });
    // Unnamed, it stays in the composed entry, and XYZ warns.
    const result = await composed(LAYER, { template: 'base', infoj: [entry] });
    expect(result.errors).toEqual([
      'locales.uk.layers.a.infoj[0].template: expected boolean or string, got object',
    ]);
    expect(result.warnings).toEqual([
      'locales.uk: Key [name_query] template caught in queryTemplate check without reference in object properties.',
    ]);
  });

  it('warns on a key for another format than the composed layer has', async () => {
    // The template sets the format, so the key is only checked composed.
    expect(
      await composed(LAYER, { template: 'base', mvt_cache: 'cache_table' }),
    ).toEqual({
      errors: [],
      warnings: [
        'locales.uk.layers.a.mvt_cache: only read for format mvt, not wkt',
      ],
    });
  });

  it('warns on a deprecated key with its successor', async () => {
    expect(
      await composed(LAYER, {
        template: 'base',
        style: { default: { icon: { svg: 'a.svg' } } },
      }),
    ).toEqual({
      errors: [],
      warnings: [
        'locales.uk.layers.a.style.default.icon.svg: deprecated; use style.icon.url',
      ],
    });
  });

  it('warns on number options directly in formatterParams', async () => {
    // The formatter reads only locale and options; the rest is migrated.
    expect(
      await composed(LAYER, {
        template: 'base',
        infoj: [
          {
            field: 'a',
            type: 'numeric',
            formatterParams: { style: 'percent', precision: 0, symbol: '£' },
          },
        ],
      }),
    ).toEqual({
      errors: [],
      warnings: [
        'locales.uk.layers.a.infoj[0].formatterParams.style: deprecated; use entry.formatterParams.options.style',
        'locales.uk.layers.a.infoj[0].formatterParams.precision: deprecated; use entry.round',
        'locales.uk.layers.a.infoj[0].formatterParams.symbol: deprecated',
      ],
    });
  });

  it('warns on the legacy multi_filter keys with their filter successors', async () => {
    // The core reads only whether multi_filter is set.
    expect(
      await composed(LAYER, {
        template: 'base',
        multi_filter: {
          target: 'dialog',
          viewport: true,
          showOnLayerDisplay: true,
        },
      }),
    ).toEqual({
      errors: [],
      warnings: [
        'locales.uk.layers.a.multi_filter: deprecated; use layer.filter.dialog',
        'locales.uk.layers.a.multi_filter.target: deprecated',
        'locales.uk.layers.a.multi_filter.viewport: deprecated; use layer.filter.viewport',
        'locales.uk.layers.a.multi_filter.showOnLayerDisplay: deprecated; use layer.filter.dialog.showOnLayerDisplay',
      ],
    });
  });

  it('warns on keys which nothing reads', async () => {
    // Found in deployment workspaces; an agent removes them.
    expect(
      await composed(LAYER, {
        template: 'base',
        infoj: [{ field: 'a', note: 'for people', property: 'x' }],
        style: {
          default: { icon: { type: 'dot', align: 'center' } },
          label: { field: 'a', declutter: true },
        },
      }),
    ).toEqual({
      errors: [],
      warnings: [
        'locales.uk.layers.a.infoj[0].note: deprecated',
        'locales.uk.layers.a.infoj[0].property: deprecated',
        'locales.uk.layers.a.style.default.icon.align: deprecated',
        'locales.uk.layers.a.style.label.declutter: deprecated',
      ],
    });
  });

  it('passes database clustering on a wkt layer', async () => {
    // MAPP switches the format to cluster in the browser, not composition.
    expect(
      await composed(
        { ...LAYER, srid: '3857' },
        { template: 'base', cluster: { resolution: 0.1, hexgrid: true } },
      ),
    ).toEqual({ errors: [], warnings: [] });
  });

  it('requires the src of a module template before composition', () => {
    expect(
      validateWorkspace(STRICT, { templates: { q: { module: true } } }).errors,
    ).toEqual(['templates.q: missing src (required when module is true)']);
  });

  it('rejects null for an entry or option of the reports and dataviews panels', () => {
    // The panels throw on null and the layer view is not built.
    const layer = {
      ...LAYER,
      reports: { site: null, drawer: null, dialog: null },
      dataviews: { chart: null, drawer: null, hide: null },
    };
    expect(validateWorkspace(STRICT, layer, 'layer').errors).toEqual([
      'layer.reports.site: expected object or boolean, got null',
      'layer.reports.drawer: expected boolean, got null',
      'layer.reports.dialog: expected boolean or object, got null',
      'layer.dataviews.chart: expected object or boolean, got null',
      'layer.dataviews.chart: expected object, got null',
      'layer.dataviews.drawer: expected boolean, got null',
      'layer.dataviews.hide: expected boolean, got null',
    ]);
  });
});

describe('the keys of a typed entry:', () => {
  // A typed entry takes the keys of its type through an if/then/else chain.
  it('finds the concept of a key the type of an entry adds', () => {
    expect(conceptAt(STRICT, 'layer.infoj[0].dataview')).toBe(
      'knowledge/workspace/dataview-renderers.md',
    );
    expect(conceptAt(STRICT, 'layer.infoj[0].style')).toBe(
      'knowledge/workspace/layer/style/feature-style.md',
    );
  });

  it('groups the map keys below a key the type of an entry adds', () => {
    expect(
      keyPattern(STRICT, [
        'layer',
        'infoj',
        '[]',
        'style',
        'themes',
        'a',
        'type',
      ]),
    ).toBe('layer.infoj[].style.themes.*.type');
  });

  it('finds a deprecated key below a key the type of an entry adds', () => {
    const infoj = (type) => [{ type, style: { label: { declutter: true } } }];
    expect(
      deprecatedFindings(STRICT, { infoj: infoj('layer') }, 'layer'),
    ).toEqual([
      {
        path: 'layer.infoj[0].style.label.declutter',
        keys: ['layer', 'infoj', '[]', 'style', 'label', 'declutter'],
        replacement: null,
        concept: 'knowledge/workspace/layer/style/labels-hovers.md',
      },
    ]);
    // A dataview entry has no layer style; the key is undocumented instead.
    expect(
      deprecatedFindings(STRICT, { infoj: infoj('dataview') }, 'layer'),
    ).toEqual([]);
  });
});

describe('checkComposed:', () => {
  it('composes the concept examples and test workspaces without errors or warnings', async () => {
    expect(await checkComposed(ROOT, STRICT)).toEqual({
      errors: [],
      warnings: [],
    });
  });
});
