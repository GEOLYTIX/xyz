import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';
import {
  checkComposed,
  composeFile,
  localeFindings,
  recommendedFindings,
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

  it('warns on a cluster distance below the recommended minimum', async () => {
    const result = await composed(LAYER, {
      template: 'base',
      cluster: { distance: 5 },
    });
    expect(result.errors).toEqual([]);
    expect(result.warnings).toEqual([
      'locales.uk.layers.a.cluster.distance: 5 is below the recommended minimum 10',
    ]);
    // The minimum is the recommendation, not the icon size the concept advises.
    expect(
      await composed(LAYER, { template: 'base', cluster: { distance: 10 } }),
    ).toEqual({ errors: [], warnings: [] });
  });

  it('names the rule and concept of a recommended range finding', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'xyz-compose-'));
    dirs.push(dir);
    writeFileSync(
      join(dir, 'workspace.json'),
      JSON.stringify({
        locales: {
          uk: { layers: { a: { ...LAYER, cluster: { distance: 5 } } } },
        },
      }),
    );
    const { locales } = await composeFile('workspace.json', dir);
    expect(
      localeFindings(STRICT, locales[0]).filter(
        ({ rule }) => rule === 'recommended',
      ),
    ).toEqual([
      {
        severity: 'warning',
        rule: 'recommended',
        path: 'locales.uk.layers.a.cluster.distance',
        key: 'layer.cluster.distance',
        message: '5 is below the recommended minimum 10',
        concept: 'knowledge/workspace/layer/cluster.md',
      },
    ]);
  });

  it('warns on a recommendation of a key in a referenced definition', () => {
    const schema = structuredClone(STRICT);
    // A style key, eg. the icon scale, is declared once in the style definition.
    schema.$defs.style.properties.icon.anyOf[0].properties.scale[
      'x-xyz-recommended'
    ] = { minimum: 0.5, maximum: 3 };
    expect(
      recommendedFindings(schema, {
        ...LAYER,
        style: {
          default: { icon: { type: 'dot', scale: 5 } },
          highlight: { icon: { type: 'dot', scale: 0.2 } },
          themes: {
            // A named map entry.
            size: {
              type: 'categorized',
              field: 'size',
              cat: { a: { icon: { type: 'dot', scale: 4 } } },
            },
            // An array item.
            kind: {
              type: 'categorized',
              field: 'kind',
              categories: [{ value: 'b', icon: { type: 'dot', scale: 6 } }],
            },
          },
        },
      }),
    ).toEqual([
      'style.default.icon.scale: 5 is above the recommended maximum 3',
      'style.highlight.icon.scale: 0.2 is below the recommended minimum 0.5',
      'style.themes.size.cat.a.icon.scale: 4 is above the recommended maximum 3',
      'style.themes.kind.categories[0].icon.scale: 6 is above the recommended maximum 3',
    ]);
  });

  it('warns on a value above the recommended maximum', () => {
    const schema = structuredClone(STRICT);
    schema.$defs['layer-partial'].properties.cluster.properties.distance[
      'x-xyz-recommended'
    ].maximum = 100;
    expect(
      recommendedFindings(schema, { ...LAYER, cluster: { distance: 150 } }),
    ).toEqual(['cluster.distance: 150 is above the recommended maximum 100']);
    expect(
      recommendedFindings(schema, { ...LAYER, cluster: { distance: 100 } }),
    ).toEqual([]);
  });

  it('passes selectable false on a layer entry', () => {
    const entry = { type: 'layer', layer: 'retail_points', selectable: false };
    expect(validateWorkspace(STRICT, entry, 'entry').errors).toEqual([]);
    expect(
      validateWorkspace(STRICT, { ...entry, selectable: 'no' }, 'entry').errors,
    ).toEqual(['entry.selectable: expected boolean, got string']);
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
});

describe('checkComposed:', () => {
  it('composes the concept examples and test workspaces without errors or warnings', async () => {
    expect(await checkComposed(ROOT, STRICT)).toEqual({
      errors: [],
      warnings: [],
    });
  });
});
