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
  localeFindings,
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
      // One message for the union; the referenced dataview adds none.
      'layer.dataviews.chart: expected object or boolean, got null',
      'layer.dataviews.drawer: expected boolean, got null',
      'layer.dataviews.hide: expected boolean, got null',
    ]);
  });
});

describe('panel maps and options which fail on null:', () => {
  const errors = (layer) =>
    validateWorkspace(STRICT, { ...LAYER, ...layer }, 'layer').errors;

  it('rejects null for the reports and dataviews panels', () => {
    // A null map still has its key, so the layer view calls the panel.
    expect(errors({ reports: null, dataviews: null })).toEqual([
      'layer.reports: expected object, got null',
      'layer.dataviews: expected object, got null',
    ]);
  });

  it('rejects null for the date options of an entry and the circle units', () => {
    expect(
      errors({
        infoj: [{ field: 'day', type: 'date', options: null }],
        draw: { circle: { unitsConfig: null } },
      }),
    ).toEqual([
      'layer.infoj[0].options: expected object, got null',
      'layer.draw.circle.unitsConfig: expected object, got null',
    ]);
  });

  it('rejects an empty renderer of a dataview and a dataview entry', () => {
    // An empty dataview is the legacy guess, without a finding.
    expect(
      errors({
        dataviews: { log: { dataview: '' } },
        infoj: [{ type: 'dataview', dataview: '' }],
      }),
    ).toEqual([
      'layer.dataviews.log.dataview: "" does not match \\S',
      'layer.infoj[0].dataview: "" does not match \\S',
    ]);
  });
});

describe('layer reports:', () => {
  const errors = (reports) =>
    validateWorkspace(STRICT, { ...LAYER, reports }, 'layer').errors;

  it('checks the link keys of a layer report', () => {
    expect(
      errors({
        site: {
          template: 'site',
          label: 'Site',
          params: { custom: 1 },
          icon: 'print',
          icon_class: 'red',
          link_class: 'wide',
          data_id: 'site',
          dialog: true,
        },
        external: { url: 'https://example.com', label: 'External' },
      }),
    ).toEqual([]);
    // Report script config belongs in the open params or report_params.
    expect(errors({ site: { template: 'site', title: 'Site' } })).toEqual([
      'layer.reports.site.title: not allowed; no concept documents it',
    ]);
  });

  it('directs icon_name to icon and classList to removal', () => {
    const layer = {
      ...LAYER,
      reports: {
        classList: 'wide',
        site: { template: 'site', icon_name: 'print' },
      },
    };
    expect(validateWorkspace(STRICT, layer, 'layer').errors).toEqual([]);
    expect(deprecatedFindings(STRICT, layer, 'layer')).toEqual([
      {
        path: 'layer.reports.classList',
        keys: ['layer', 'reports', 'classList'],
        replacement: null,
        concept: 'knowledge/views/linked-views.md',
      },
      {
        path: 'layer.reports.site.icon_name',
        keys: ['layer', 'reports', 'site', 'icon_name'],
        replacement: 'layer.reports.*.icon',
        concept: 'knowledge/views/linked-views.md',
      },
    ]);
  });
});

describe('layer features:', () => {
  const errors = (layer) => validateWorkspace(STRICT, layer, 'layer').errors;

  it('requires inline features for featureLocation', () => {
    // Features loaded from the table are not looked up.
    expect(errors({ ...LAYER, featureLocation: true })).toEqual([
      'layer: missing features (required when featureLocation is true)',
    ]);
    expect(errors({ ...LAYER, featureLocation: true, features: null })).toEqual(
      ['layer: missing features (required when featureLocation is true)'],
    );
    // Without featureLocation, null unsets the features of a template.
    expect(errors({ ...LAYER, features: null })).toEqual([]);
    const { table, dbs, ...inline } = LAYER;
    expect(
      errors({
        ...inline,
        format: 'geojson',
        featureLocation: true,
        features: [
          {
            type: 'Feature',
            id: 1,
            geometry: { type: 'Point', coordinates: [0, 51] },
            properties: { id: 1 },
          },
        ],
      }),
    ).toEqual([]);
  });

  it('takes featureSet and featureLookup true only on a layer entry', () => {
    expect(errors({ ...LAYER, featureSet: true, featureLookup: true })).toEqual(
      [
        'layer.featureSet: expected array, got boolean',
        'layer.featureLookup: expected array, got boolean',
      ],
    );
    expect(
      errors({ ...LAYER, featureSet: [1], featureLookup: [{ id: 1 }] }),
    ).toEqual([]);
    expect(
      errors({
        ...LAYER,
        infoj: [
          { type: 'layer', layer: 'b', featureSet: true, featureLookup: true },
          { type: 'mvt_clone', layer: 'b', featureLookup: [{ id: 1 }] },
          { field: 'a', featureSet: true },
        ],
      }),
    ).toEqual([
      'layer.infoj[2].featureSet: not allowed; no concept documents it',
    ]);
  });
});

describe('theme cat arrays:', () => {
  const theme = (cat) => ({
    ...LAYER,
    style: { themes: { t: { type: 'categorized', field: 'a', cat } } },
  });

  it('closes the categories and their style', () => {
    expect(
      validateWorkspace(
        STRICT,
        theme([
          { value: 'a', label: 'A', keys: ['a'], fillColor: '#fff' },
          { style: { fillColour: '#000' }, strokeColour: '#000' },
        ]),
        'layer',
      ).errors,
    ).toEqual([
      'layer.style.themes.t.cat[1].style.fillColour: not allowed; no concept documents it',
      'layer.style.themes.t.cat[1].strokeColour: not allowed; no concept documents it',
    ]);
  });

  it('finds deprecated keys in the category style of both cat forms', () => {
    const style = { icon: { type: 'dot', align: 'left' } };
    for (const [cat, path] of [
      [[{ style }], 'cat[0]'],
      [{ a: { style } }, 'cat.a'],
    ])
      expect(
        deprecatedFindings(STRICT, theme(cat), 'layer').map(
          (found) => found.path,
        ),
      ).toEqual([`layer.style.themes.t.${path}.style.icon.align`]);
  });
});

describe('the keys of a typed entry:', () => {
  it('rejects a role string on a layer entry and takes its roles', () => {
    // An entry is gated by its roles object, not the role of a layer.
    const infoj = (entry) => [{ type: 'layer', layer: 'b', ...entry }];
    expect(
      validateWorkspace(
        STRICT,
        { ...LAYER, infoj: infoj({ role: 'analyst' }) },
        'layer',
      ).errors,
    ).toEqual(['layer.infoj[0].role: not allowed; no concept documents it']);
    expect(
      validateWorkspace(
        STRICT,
        { ...LAYER, infoj: infoj({ roles: { analyst: true } }) },
        'layer',
      ).errors,
    ).toEqual([]);
  });

  it('links a key of a typed entry to the concept of its type', () => {
    // Each entry has a table: an object of a dataview, the string of a layer.
    const layer = {
      ...LAYER,
      key: 'a',
      infoj: [
        { type: 'dataview', dataview: 'Json', table: 'example.log' },
        { type: 'layer', layer: 'b', table: 1 },
        { field: 'a', table: 'example.log' },
      ],
    };
    const findings = localeFindings(STRICT, {
      key: 'uk',
      locale: { name: 'UK' },
      layers: [layer],
      missing: [],
    }).map(({ path, key, message, concept }) => ({
      path,
      key,
      message,
      concept,
    }));
    expect(findings).toEqual([
      {
        path: 'locales.uk.layers.a.infoj[0].table',
        key: 'layer.infoj[].table',
        message: 'expected object, got string',
        concept: 'knowledge/workspace/dataview-renderers.md',
      },
      {
        path: 'locales.uk.layers.a.infoj[1].table',
        key: 'layer.infoj[].table',
        message: 'expected string, got integer',
        concept: 'knowledge/workspace/layer/data-source.md',
      },
      {
        path: 'locales.uk.layers.a.infoj[2].table',
        key: 'layer.infoj[].table',
        message: 'not allowed; no concept documents it',
        concept: null,
      },
    ]);
    expect(conceptAt(STRICT, 'layer.infoj[0].table', layer)).toBe(
      'knowledge/workspace/dataview-renderers.md',
    );
    expect(conceptAt(STRICT, 'layer.infoj[1].table', layer)).toBe(
      'knowledge/workspace/layer/data-source.md',
    );
  });

  it('groups the map keys of a typed entry by its type', () => {
    // A layer entry has style themes; a dataview entry has no style.
    const layer = {
      infoj: [{ type: 'layer', style: { themes: { a: { type: 'basic' } } } }],
    };
    const keys = ['layer', 'infoj', 0, 'style', 'themes', 'a', 'type'];
    expect(keyPattern(STRICT, keys, layer)).toBe(
      'layer.infoj[].style.themes.*.type',
    );
  });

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
