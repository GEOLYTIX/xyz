import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { ajvValidator } from './ajv.mjs';
import { collectExamples, combineExamples } from './examples.mjs';
import { buildSchema, testObjects, validateWorkspace } from './schema.mjs';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));

const SCHEMAS = [false, true].map((strict) => {
  const schema = buildSchema(ROOT, { strict });
  return {
    name: strict ? 'strict' : 'open',
    schema,
    ajv: ajvValidator(schema),
  };
});

/** The locales of a workspace and their layers, as [label, value, def]. */
function parts(label, workspace) {
  const locales = {
    ...workspace.locales,
    ...(workspace.locale && { locale: workspace.locale }),
  };
  const result = [];
  for (const [key, locale] of Object.entries(locales)) {
    if (locale?.constructor !== Object) continue;
    result.push([`${label} locale ${key}`, locale, 'locale']);
    for (const [name, layer] of Object.entries(locale.layers ?? {}))
      if (layer?.constructor === Object)
        result.push([`${label} layer ${key}.${name}`, layer, 'layer']);
  }
  return result;
}

/**
The repository test workspaces with their file templates, the concept
examples and the combined example workspace; each workspace also with its
locales and layers on their own.
*/
function corpus() {
  const examples = collectExamples(ROOT);
  const workspaces = [
    ...testObjects(ROOT),
    ...examples.map((example) => [
      `${example.path} ${example.id}`,
      example.workspace,
      undefined,
    ]),
    ['combined examples', combineExamples(examples), undefined],
  ];
  return workspaces.flatMap(([label, value, def]) =>
    def ? [[label, value, def]] : [[label, value], ...parts(label, value)],
  );
}

/** Whether both validators pass or both fail a value, with their reasons. */
function verdicts({ schema, ajv }, value, def) {
  const errors = validateWorkspace(schema, value, def).errors;
  const result = ajv(value, def);
  return {
    internal: errors.length === 0,
    ajv: result.valid,
    errors,
    ajvErrors: result.errors
      .filter((error) => !['anyOf', 'if'].includes(error.keyword))
      .map((error) => `${error.instancePath} ${error.message}`),
  };
}

/**
Verdict preservation, not an independent validation: validateWorkspace
decides with Ajv, then translates its errors and walks the keys. Both must
leave Ajv's verdict unchanged: no error may be dropped and no documented key
reported, outside the template exemption. The schema semantics are pinned by
the cases below, whose verdicts and messages are written out.
*/
describe('validateWorkspace and Ajv:', () => {
  const objects = corpus();

  it('covers the test workspaces, examples and combined workspace', () => {
    expect(objects.length).toBeGreaterThan(200);
  });

  for (const target of SCHEMAS) {
    it(`agree on pass or fail on the ${target.name} schema`, () => {
      const disagreements = objects
        .map(([label, value, def]) => ({
          label,
          ...verdicts(target, value, def),
        }))
        .filter((result) => result.internal !== result.ajv);
      expect(disagreements).toEqual([]);
    });
  }
});

/** A layer which meets the strict requirements, without a locale.layer. */
const LAYER = {
  name: 'Points',
  format: 'wkt',
  dbs: 'DEVDB',
  table: 'public.points',
  geom: 'geom',
  qID: 'id',
  srid: '4326',
};

const { qID, srid, ...withoutQID } = LAYER;

/**
Cases where the validators diverged, which the strict schema fixed, or which
pin an important constraint, with the verdict of the open and the strict
schema, and optionally the strict messages.
*/
const CASES = [
  // Fixed in 446d81e72.
  {
    name: 'an object without documented keys is open',
    workspace: {
      locale: { layers: { a: { ...LAYER, queryparams: { x: 1 } } } },
    },
    open: true,
    strict: true,
  },
  {
    name: 'a layer takes qID and srid from locale.layer',
    workspace: {
      locale: { layer: { qID: 'id', srid: '4326' }, layers: { a: withoutQID } },
    },
    open: true,
    strict: true,
  },
  {
    name: 'a partial locale.layer',
    workspace: { locale: { layer: { format: 'wkt' }, layers: { a: LAYER } } },
    open: true,
    strict: true,
  },
  {
    name: 'a layer without format',
    workspace: { locale: { layers: { a: { ...LAYER, format: undefined } } } },
    open: true,
    strict: false,
  },
  {
    name: 'a layer without qID and srid and no locale.layer',
    workspace: { locale: { layers: { a: withoutQID } } },
    open: true,
    strict: false,
  },
  // Divergences found by the differential test.
  {
    name: 'a null role gates the layer',
    workspace: {
      locale: { layers: { a: { ...LAYER, roles: { admin: null } } } },
    },
    open: true,
    strict: true,
  },
  {
    name: 'a null alternative does not meet a requirement',
    workspace: {
      locale: {
        layers: { a: { ...LAYER, table: undefined, features: null } },
      },
    },
    open: true,
    strict: false,
  },
  {
    name: 'an icon of an icon array is checked as an icon',
    workspace: {
      locale: {
        layers: {
          a: {
            ...LAYER,
            style: {
              default: { icon: [{ type: 'dot' }, { type: 'template' }] },
            },
          },
        },
      },
    },
    open: true,
    strict: false,
  },
  {
    name: 'a theme category icon is checked as a style icon',
    workspace: {
      locale: {
        layers: {
          a: {
            ...LAYER,
            style: {
              theme: {
                type: 'categorized',
                field: 'type',
                categories: [{ value: 'a', icon: { color: 5 } }],
              },
            },
          },
        },
      },
    },
    open: false,
    strict: false,
  },
  // Important constraints, with their messages.
  {
    name: 'a required key is not null',
    workspace: { locale: { layers: { a: { ...LAYER, format: null } } } },
    open: false,
    strict: false,
    errors: [
      'locale.layers.a: missing format',
      'locale.layers.a.format: expected string, got null',
    ],
  },
  {
    name: 'a key set by a sibling is required',
    workspace: {
      locale: {
        layers: { a: { ...LAYER, geom: undefined, draw: { point: true } } },
      },
    },
    open: true,
    strict: false,
    errors: ['locale.layers.a: missing geom (required when draw is set)'],
  },
  {
    name: 'a jsonb_field requires its jsonb_key',
    workspace: {
      locale: {
        layers: {
          a: { ...LAYER, infoj: [{ field: 'value', jsonb_field: 'data' }] },
        },
      },
    },
    open: true,
    strict: false,
    errors: [
      'locale.layers.a.infoj[0]: missing jsonb_key (required when jsonb_field is set)',
    ],
  },
  {
    name: "an entry's template does not exempt its requirements",
    workspace: {
      locale: {
        layers: {
          a: {
            ...LAYER,
            infoj: [{ field: 'value', template: true, jsonb_field: 'data' }],
          },
        },
      },
    },
    open: true,
    strict: false,
    errors: [
      'locale.layers.a.infoj[0]: missing jsonb_key (required when jsonb_field is set)',
    ],
  },
  {
    name: 'a jsonb_key alone is not required to have a jsonb_field',
    workspace: {
      locale: {
        layers: {
          a: { ...LAYER, infoj: [{ field: 'value', jsonb_key: 'k' }] },
        },
      },
    },
    open: true,
    strict: true,
  },
  {
    name: 'a dataview of a layer and an entry names its renderer, not only its options',
    workspace: {
      locale: {
        layers: {
          a: {
            ...LAYER,
            dataviews: { b: { query: 'q', table: { columns: [] } } },
            infoj: [{ type: 'dataview', query: 'q', chart: { type: 'bar' } }],
          },
        },
      },
    },
    open: true,
    strict: false,
    errors: [
      'locale.layers.a.dataviews.b: missing dataview',
      'locale.layers.a.infoj[0]: missing dataview (required when type is "dataview")',
    ],
  },
  {
    name: 'plugin options are accepted next to the renderer',
    workspace: {
      locale: {
        layers: {
          a: {
            ...LAYER,
            dataviews: {
              drawer: false,
              b: { dataview: 'tabulator', query: 'q', table: { layout: 'x' } },
            },
            infoj: [
              { type: 'dataview', dataview: 'chartjs', chart: { type: 'bar' } },
              { type: 'text', field: 'a' },
            ],
          },
        },
      },
    },
    open: true,
    strict: true,
  },
  {
    name: 'a layer entry takes featureSet and featureLookup from its data',
    workspace: {
      locale: {
        layers: {
          a: {
            ...LAYER,
            infoj: [
              { type: 'layer', layer: 'b', query: 'q', featureSet: true },
              { type: 'layer', layer: 'c', field: 'f', featureLookup: true },
            ],
          },
        },
      },
    },
    open: true,
    strict: true,
  },
  {
    name: 'an extent across the antimeridian',
    workspace: {
      locale: {
        extent: { north: -34, south: -47.5, west: 166.4, east: 184.6 },
        layers: { a: LAYER },
      },
    },
    open: true,
    strict: true,
  },
  {
    name: 'an enum and a type union',
    workspace: {
      locale: { layers: { a: { ...LAYER, srid: 1.5, display: 'yes' } } },
    },
    open: false,
    strict: false,
    errors: [
      'locale.layers.a.srid: expected string or integer, got number',
      'locale.layers.a.display: expected boolean, got string',
    ],
  },
  {
    name: 'mixed errors: a missing key, a wrong type and an undocumented key',
    workspace: {
      locale: {
        layers: {
          a: { ...LAYER, qID: undefined, zIndex: 'x', colour: 'red' },
        },
      },
    },
    open: false,
    strict: false,
    errors: [
      'locale.layers.a: missing qID (required when format is "wkt" or "geojson" or "cluster" or "vector")',
      'locale.layers.a.zIndex: expected integer, got string',
      'locale.layers.a.colour: not allowed; no concept documents it',
    ],
  },
];

describe('validateWorkspace and Ajv cases:', () => {
  for (const { name, workspace, errors, ...expected } of CASES) {
    // JSON drops undefined keys, as a workspace file would.
    const value = JSON.parse(JSON.stringify(workspace));
    for (const target of SCHEMAS) {
      it(`${name} (${target.name})`, () => {
        const valid = expected[target.name];
        expect(verdicts(target, value)).toMatchObject({
          internal: valid,
          ajv: valid,
        });
      });
    }
    if (errors)
      it(`${name} (strict messages)`, () => {
        expect(verdicts(SCHEMAS[1], value).errors).toEqual(errors);
      });
  }
});
