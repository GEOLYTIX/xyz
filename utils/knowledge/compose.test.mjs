import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';
import { checkComposed, composeFile, validateComposed } from './compose.mjs';
import { buildSchema } from './schema.mjs';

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
Write a workspace whose layer `a` merges the template file `layer.json`, and
return the validation of the composed workspace.
*/
async function composed(template, layer = { template: 'base' }) {
  const dir = mkdtempSync(join(tmpdir(), 'xyz-compose-'));
  dirs.push(dir);
  writeFileSync(join(dir, 'layer.json'), JSON.stringify(template));
  writeFileSync(
    join(dir, 'workspace.json'),
    JSON.stringify({
      templates: { base: { src: 'file:./layer.json' } },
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

describe('checkComposed:', () => {
  it('composes the concept examples and test workspaces without errors', async () => {
    const { errors } = await checkComposed(ROOT, STRICT);
    expect(errors).toEqual([]);
  });
});
