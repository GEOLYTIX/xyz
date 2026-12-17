import getKeyMethod from '@geolytix/xyz-app/mod/workspace/_workspace.js';
import checkWorkspaceCache from '@geolytix/xyz-app/mod/workspace/cache.js';
import sharedThemes from '@geolytix/xyz-app/mod/workspace/sharedThemes.js';
import { createMocks } from 'node-mocks-http';
import { beforeAll, describe, expect, it } from 'vitest';
import assignSharedThemes from '../../../../mapp/lib/utils/sharedThemes.mjs';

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

describe('workspace/sharedThemes', () => {
  beforeAll(async () => {
    globalThis.xyzEnv = {
      WORKSPACE: 'file:./tests/assets/workspace_shared_themes.json',
    };

    await checkWorkspaceCache(true);
  });

  it('is not applied without the param', async () => {
    const locale = await getLocale();

    expect(locale.sharedThemes).toBeUndefined();
    expect(layer(locale, 'a').style.themes.brands.categories).toHaveLength(30);
    expect(layer(locale, 'b').style.themes.brands.categories).toHaveLength(30);
  });

  it('returns the categories of multiple layers once', async () => {
    const locale = await getLocale({ shared_themes: true });

    expect(locale.sharedThemes).toHaveLength(1);
    expect(locale.sharedThemes[0]).toHaveLength(30);

    // The overrides of the layer are kept.
    expect(layer(locale, 'b').style.themes.brands).toEqual({
      type: 'categorized',
      title: 'Competitors',
      field: 'fascia',
      shared: { categories: 0 },
    });

    // Small categories are not shared.
    expect(layer(locale, 'other').style.theme.categories).toHaveLength(1);
  });

  it('is the same locale after the categories have been assigned', async () => {
    const locale = await getLocale();
    const shared = await getLocale({ shared_themes: true });

    expect(assignSharedThemes(shared)).toEqual(locale);
  });

  it('does not modify the cached workspace', async () => {
    await getLocale({ shared_themes: true });

    const locale = await getLocale();

    expect(layer(locale, 'a').style.themes.brands.categories).toHaveLength(30);
    expect(layer(locale, 'a').style.themes.brands.shared).toBeUndefined();
  });

  it('does not return a layer restricted by a role', async () => {
    const locale = await getLocale({ shared_themes: true });

    expect(layer(locale, 'restricted')).toBeUndefined();

    const restricted = await getLocale({
      shared_themes: true,
      user: { roles: ['restricted'] },
    });

    expect(layer(restricted, 'restricted').style.themes.brands.shared).toEqual({
      categories: 0,
    });
  });

  it('shares only identical categories', () => {
    const categories = (fillColor) =>
      Array.from({ length: 50 }, (_, i) => ({
        value: i,
        style: { fillColor },
      }));

    const theme = (key, value) => ({ style: { theme: { [key]: value } } });

    const locale = sharedThemes({
      layers: [
        theme('categories', categories('#f00')),
        theme('categories', categories('#0f0')),
        theme('cat_arr', categories('#00f')),
        theme('categories', categories('#00f')),
        { key: 'tiles' },
        { style: { theme: 'brands', themes: null } },
      ],
    });

    expect(locale.sharedThemes).toEqual([categories('#00f')]);
    expect(locale.layers[0].style.theme.categories).toHaveLength(50);
    expect(locale.layers[1].style.theme.categories).toHaveLength(50);
    expect(locale.layers[2].style.theme).toEqual({ shared: { cat_arr: 0 } });
    expect(locale.layers[3].style.theme).toEqual({ shared: { categories: 0 } });
  });

  it('returns a locale without a layers array unchanged', async () => {
    const locale = await getLocale({ layers: undefined, shared_themes: true });

    expect(locale.sharedThemes).toBeUndefined();
    expect(locale.layers.a).toBeDefined();
  });
});
