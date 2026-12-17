import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { composeWorkspace } from './compose.mjs';
import { connectionNames, localeRequests, queryRunner } from './queries.mjs';

const dirs = [];

afterEach(() => {
  for (const dir of dirs.splice(0))
    rmSync(dir, { recursive: true, force: true });
});

const LAYER = {
  format: 'wkt',
  table: 'public.points',
  geom: 'geom',
  qID: 'id',
  srid: '4326',
};

/** The results of the queries of layers, by user and the place of the query. */
async function run({ layers, templates, files = {}, ...options }) {
  const { locale, names = ['DEVDB'], roles = ['a'] } = options;
  const dir = mkdtempSync(join(tmpdir(), 'xyz-queries-'));
  dirs.push(dir);
  for (const [name, text] of Object.entries(files))
    writeFileSync(join(dir, name), text);
  writeFileSync(
    join(dir, 'workspace.json'),
    JSON.stringify({
      dbs: 'DEVDB',
      templates,
      locales: { uk: { name: 'UK', ...locale, layers } },
    }),
  );
  const results = {};
  const runQueries = queryRunner(names);
  await composeWorkspace({
    file: 'workspace.json',
    cwd: dir,
    users: () =>
      Object.fromEntries(roles.map((role) => [role, { roles: ['*', role] }])),
    visitAdmin: () => {},
    visitUser: async (item, label, user) => {
      results[label] = Object.fromEntries(
        (await runQueries(item, label, user)).map(
          ({ layer, keys, status, message }) => [
            [layer, ...keys].filter((key) => key !== undefined).join('.'),
            message ? `${status}: ${message}` : status,
          ],
        ),
      );
    },
  });
  return results;
}

const dataview = (query, queryparams) => ({
  dataviews: { d: { query, queryparams } },
});

/** The result of one dataview of a layer for the user a. */
async function result(query, queryparams, options) {
  const results = await run({
    layers: { l: { ...LAYER, ...dataview(query, queryparams) } },
    ...options,
  });
  return results.a['l.dataviews.d.query'];
}

describe('localeRequests:', () => {
  const requests = (layer, locale = {}) =>
    localeRequests({
      key: 'uk',
      locale,
      layers: [{ key: 'l', ...LAYER, ...layer }],
    });

  it('requests the data and a location with the params of MAPP', () => {
    const [data, location] = requests({ infoj: [{ field: 'name' }] });
    expect(data.params).toMatchObject({
      geom: 'geom',
      layer: 'l',
      locale: 'uk',
      table: 'public.points',
      template: 'wkt',
    });
    expect(location.params).toMatchObject({
      id: '1',
      template: 'location_get',
    });
  });

  it('requests the template of a database cluster', () => {
    const [data] = requests({ srid: '3857', cluster: { resolution: 0.1 } });
    expect(data.params).toMatchObject({ resolution: 0.1, template: 'cluster' });
  });

  it('requests no data without a table or for a tile layer', () => {
    expect(requests({ table: undefined })).toEqual([]);
    expect(requests({ format: 'tiles' })).toEqual([]);
  });

  it('requests the location of a layer with features, but not of a featureLocation layer', () => {
    const layer = {
      features: [],
      infoj: [{ field: 'a', edit: { query: 'q' } }],
    };
    const places = (rest) =>
      requests({ ...layer, ...rest }).map(({ keys }) => keys.join('.'));
    expect(places()).toEqual(['infoj', 'infoj.0.edit.query']);
    expect(places({ featureLocation: true })).toEqual([]);
  });

  it('requests the fields of the current style, not those configured', () => {
    const fields = (layer) => requests(layer)[0].params.fields;
    expect(
      fields({
        params: { default_fields: ['a'], fields: ['replaced'] },
        cluster: { label: 'b' },
        style: {
          hovers: { x: { field: 'c' } },
          icon_scaling: { fields: { x: { field: 'd' } } },
          label: 'y',
          labels: { x: { field: 'no' }, y: { field: 'e' } },
          themes: { x: { skip: true, field: 'no' }, y: { fields: ['f', 'g'] } },
        },
      }),
    ).toEqual(['a', 'e', 'c', 'd', 'b', 'f', 'g']);
    expect(fields({ params: { fields: ['replaced'] } })).toEqual([]);
    expect(fields({ style: null, params: null })).toEqual([]);
    const style = { hovers: null, icon_scaling: null, labels: null };
    expect(fields({ style: { ...style, themes: null } })).toEqual([]);
  });

  it('requests empty or dynamic edit options without a query', () => {
    const template = (edit, entry) =>
      requests({ infoj: [{ field: 'a', ...entry, edit }] })
        .filter(({ keys }) => keys.includes('edit'))
        .map(({ keys, params }) => [keys.at(-1), params.template]);
    expect(template({ options: [] })).toEqual([['options', 'distinct_values']]);
    expect(template({ options: ['x'], dynamic: true })).toEqual([
      ['options', 'distinct_values'],
    ]);
    expect(template({ options: [] }, { jsonb_field: 'b' })).toEqual([
      ['options', 'distinct_values_json'],
    ]);
    expect(template({ options: ['x'] })).toEqual([]);
    expect(template({})).toEqual([]);
  });

  it('requests the values or range a listed filter does not configure', () => {
    const filters = (infoj, layer) =>
      requests({ infoj, ...layer })
        .filter(({ keys }) => keys.includes('filter'))
        .map(
          ({ keys, params }) => `${keys[1]} ${params.field} ${params.template}`,
        );
    expect(
      filters([
        { field: 'a', filter: 'in' },
        { field: 'b', filter: { type: 'ni', field: 'c' } },
        { field: 'd', filter: { type: 'in', in: ['x'] } },
        { field: 'e', filter: 'numeric' },
        { field: 'f', filter: { type: 'integer', min: 0, max: 9 } },
        { field: 'g', type: 'integer', filter: true },
        { field: 'h', type: 'numeric', min: 0, max: 9, filter: {} },
        { field: 'i', filter: 'like' },
        { field: 'j', type: 'numeric' },
        { field: 'k', filter: { type: 'numeric', minmax_query: 'range' } },
      ]),
    ).toEqual([
      '9 k range',
      '0 a distinct_values',
      '1 c distinct_values',
      '3 e field_minmax',
      '5 g field_minmax',
    ]);
    const entries = [
      { field: 'a', type: 'numeric' },
      { field: 'b', type: 'integer' },
      { field: 'c', filter: 'in' },
    ];
    const listed = (filter, layer) => filters(entries, { filter, ...layer });
    expect(listed({ include: ['a'], exclude: ['c'] })).toEqual([
      '0 a field_minmax',
    ]);
    expect(listed({ includeAll: true }, { infoj_skip: ['a'] })).toEqual([
      '1 b field_minmax',
      '2 c distinct_values',
    ]);
    expect(listed({ hidden: true })).toEqual([]);
    expect(listed(null)).toEqual(['2 c distinct_values']);
  });

  it('resolves flags, and merges the queryparams of the layer', () => {
    const { params } = requests({
      queryparams: { a: 1 },
      infoj: [{ query: 'q', queryparams: { id: true, table: true } }],
    }).at(-1);
    expect(params).toMatchObject({
      a: 1,
      id: '1',
      layer: 'l',
      locale: 'uk',
      table: 'public.points',
      template: 'q',
    });
  });

  it('finds the queries of a hover, filter, edit and plugin', () => {
    const found = requests({
      style: { hover: { display: true, field: 'name' } },
      filter: { infoj: [{ field: 'a', minmax_query: 'range' }] },
      infoj: [{ field: 'b', edit: { query: 'options' } }],
      plugin: { steps: [{ query: 'step' }] },
    });
    expect(
      found.map(({ keys, params }) => [keys.join('.'), params.template]),
    ).toEqual([
      ['format', 'wkt'],
      ['infoj', 'location_get'],
      ['style.hover', 'infotip'],
      ['filter.infoj.0.minmax_query', 'range'],
      ['infoj.0.edit.query', 'options'],
      ['plugin.steps.0.query', 'step'],
    ]);
  });

  it('searches the gazetteer only with a layer the user gets', () => {
    const searches = (layer) =>
      requests(
        {},
        { gazetteer: { layer, qterm: 'name', datasets: [{ qterm: 'b' }] } },
      ).filter(({ def }) => def === 'locale');
    expect(searches('l').map(({ params }) => params.qterm)).toEqual([
      'name',
      'b',
    ]);
    expect(searches('other')).toEqual([]);
  });

  it('does not change the composed layer', () => {
    const layer = {
      key: 'l',
      ...LAYER,
      queryparams: { a: 1 },
      ...dataview('q', { table: true }),
    };
    const before = structuredClone(layer);
    localeRequests({ key: 'uk', locale: {}, layers: [layer] });
    expect(layer).toEqual(before);
  });
});

describe('queryRunner:', () => {
  const sql = (template, rest) => ({ q: { template, ...rest } });

  it('passes the core queries of a layer', async () => {
    const { a } = await run({
      layers: { l: { ...LAYER, infoj: [{ field: 'name' }] } },
    });
    expect(a).toEqual({ 'l.format': 'passed', 'l.infoj': 'passed' });
  });

  it('fails a query whose template does not exist', async () => {
    expect(await result('q')).toBe('failed: Template: q not found.');
  });

  it('fails a template only for the role which may not access it', async () => {
    const results = await run({
      roles: ['a', 'b'],
      templates: sql('SELECT 1', { role: 'b' }),
      layers: { l: { ...LAYER, ...dataview('q') } },
    });
    expect(results.a['l.dataviews.d.query']).toMatch(
      /^failed: User does not have access/,
    );
    expect(results.b['l.dataviews.d.query']).toBe('passed');
  });

  it('fails a query of another layer only for the role which lacks it', async () => {
    const results = await run({
      roles: ['a', 'b'],
      templates: sql('SELECT 1'),
      layers: {
        l: { ...LAYER, ...dataview('q', { layer: 'other' }) },
        other: { ...LAYER, roles: { b: true } },
      },
    });
    expect(results.a['l.dataviews.d.query']).toMatch(/^failed: Access to/);
    expect(results.b['l.dataviews.d.query']).toBe('passed');
  });

  describe('layer_template:', () => {
    const layers = {
      l: { ...LAYER, dbs: 'A', ...dataview('q', { layer_template: 't' }) },
    };

    it('fails only for the role which may not access it, in any order', async () => {
      const templates = { ...sql('SELECT 1'), t: { ...LAYER, role: 'b' } };
      for (const roles of [
        ['a', 'b'],
        ['b', 'a'],
      ]) {
        const results = await run({
          layers,
          templates,
          roles,
          names: ['A', 'DEVDB'],
        });
        expect(results.a['l.dataviews.d.query']).toMatch(
          /^failed: User does not have access/,
        );
        expect(results.b['l.dataviews.d.query']).toBe('passed');
      }
    });

    it('takes the dbs of the template', async () => {
      const templates = { ...sql('SELECT 1'), t: { ...LAYER, dbs: 'B' } };
      const query = async (names) =>
        (await run({ layers, templates, names })).a['l.dataviews.d.query'];
      expect(await query([])).toBe('passed');
      expect(await query(['A'])).toBe('failed: no DBS_B key for dbs B');
    });
  });

  it('fails a default field which the layer does not reference', async () => {
    const { a } = await run({
      layers: { l: { ...LAYER, params: { default_fields: ['other'] } } },
    });
    expect(a['l.format']).toBe('failed: other field not accessible on l layer');
  });

  it('fails a gazetteer table which its layer does not reference', async () => {
    const gazetteer = { layer: 'l', qterm: 'name', table: 'public.other' };
    const { a } = await run({ locale: { gazetteer }, layers: { l: LAYER } });
    expect(a.gazetteer).toBe(
      'failed: Access to public.other table param forbidden.',
    );
  });

  it('fails a dbs without a connection, if the connections are known', async () => {
    const templates = sql('SELECT 1', { dbs: 'OTHER' });
    expect(await result('q', {}, { templates })).toBe(
      'failed: no DBS_OTHER key for dbs OTHER',
    );
    expect(await result('q', {}, { templates, names: [] })).toBe('passed');
  });

  it('does not test a query which needs values or writes', async () => {
    const templates = sql('SELECT ${a}, %{b}, %{b}');
    expect(await result('q', {}, { templates })).toBe(
      'untested: needs params: a, b',
    );
    expect(await result('q', { a: 'x', b: 1 }, { templates })).toBe('passed');
    expect(await result('q', {}, { templates: sql('INSERT %{body}') })).toBe(
      'untested: needs a request body',
    );
    expect(await result('location_delete')).toBe(
      'untested: writes to the database',
    );
  });

  it('checks the access to a module without running it', async () => {
    globalThis.moduleRan = false;
    const results = await run({
      roles: ['a', 'b'],
      files: {
        'm.js': 'globalThis.moduleRan = true; export default () => "";',
      },
      templates: { q: { src: 'file:./m.js', module: true, role: 'b' } },
      layers: { l: { ...LAYER, ...dataview('q') } },
    });
    expect(globalThis.moduleRan).toBe(false);
    delete globalThis.moduleRan;
    expect(results.a['l.dataviews.d.query']).toMatch(
      /^failed: User does not have access/,
    );
    expect(results.b['l.dataviews.d.query']).toBe(
      'untested: module, its SQL is not built',
    );
  });
});

describe('connectionNames:', () => {
  it('takes only the names of the DBS_* keys', () => {
    expect(connectionNames({ DBS_A: 'postgres://secret', SRC_B: 'b' })).toEqual(
      ['A'],
    );
  });
});
