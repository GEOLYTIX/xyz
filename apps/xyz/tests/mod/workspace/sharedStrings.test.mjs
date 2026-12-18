import getKeyMethod from '@geolytix/xyz-app/mod/workspace/_workspace.js';
import checkWorkspaceCache from '@geolytix/xyz-app/mod/workspace/cache.js';
import sharedStrings from '@geolytix/xyz-app/mod/workspace/sharedStrings.js';
import { createMocks } from 'node-mocks-http';
import { beforeAll, describe, expect, it } from 'vitest';
import assignSharedStrings from '../../../../mapp/lib/utils/sharedStrings.mjs';

/**
Requests the locale from the workspace/locale endpoint. The response is parsed from a JSON string as in the browser.
*/
async function getLocale(params) {
  const { req, res } = createMocks({
    params: { key: 'locale', layers: true, ...params },
  });

  await getKeyMethod(req, res);

  return JSON.parse(JSON.stringify(res._getData()));
}

function layer(locale, key) {
  return locale.layers.find((layer) => layer.key === key);
}

function icons(locale, key) {
  return layer(locale, key).style.themes.brands.categories.map(
    (category) => category.style.icon.svg,
  );
}

describe('workspace/sharedStrings', () => {
  beforeAll(async () => {
    globalThis.xyzEnv = {
      WORKSPACE: 'file:./tests/assets/workspace_shared_strings.json',
    };

    await checkWorkspaceCache(true);
  });

  it('is not applied without the param', async () => {
    const locale = await getLocale();

    expect(locale.sharedStrings).toBeUndefined();
    expect(icons(locale, 'a')[0]).toMatch(/^data:image/);
    expect(icons(locale, 'b')).toEqual(icons(locale, 'a'));
  });

  it('returns the icons of multiple layers once', async () => {
    const plain = await getLocale();
    const locale = await getLocale({ shared_strings: true });

    expect(locale.sharedStrings).toEqual(icons(plain, 'a'));
    expect(icons(locale, 'a')).toEqual([{ $string: 0 }, { $string: 1 }]);
    expect(icons(locale, 'b')).toEqual([{ $string: 0 }, { $string: 1 }]);

    // The overrides of the layer are kept.
    expect(layer(locale, 'b').style.themes.brands.field).toEqual('fascia');
  });

  it('is the same locale after the strings have been assigned', async () => {
    const locale = await getLocale();
    const shared = await getLocale({ shared_strings: true });

    expect(shared.sharedStrings).toBeDefined();
    expect(assignSharedStrings(shared)).toEqual(locale);
  });

  it('does not return a layer restricted by a role', async () => {
    const locale = await getLocale({ shared_strings: true });

    expect(layer(locale, 'restricted')).toBeUndefined();

    const restricted = await getLocale({
      shared_strings: true,
      user: { roles: ['restricted'] },
    });

    expect(icons(restricted, 'restricted')[0]).toEqual({ $string: 0 });
  });

  it('shares repeated strings of 256 or more characters', () => {
    const long = 'a'.repeat(256);
    const short = 'b'.repeat(255);
    const once = 'c'.repeat(256);

    const locale = {
      description: long,
      layers: [
        { key: 'a', filter: null, zoom: 1, values: [long, short, once] },
        { key: 'b', values: [short] },
      ],
    };

    const copy = structuredClone(locale);

    expect(sharedStrings(locale)).toEqual({
      description: { $string: 0 },
      layers: [
        {
          key: 'a',
          filter: null,
          zoom: 1,
          values: [{ $string: 0 }, short, once],
        },
        { key: 'b', values: [short] },
      ],
      sharedStrings: [long],
    });

    // The locale may reference the cached workspace and must not be modified.
    expect(locale).toEqual(copy);
  });

  it('returns a locale without repeated long strings unchanged', () => {
    const locale = { key: 'test', layers: [{ key: 'a' }, { key: 'a' }] };

    expect(sharedStrings(locale)).toBe(locale);
  });
});
