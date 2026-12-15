import checkWorkspaceCache from '@geolytix/xyz-app/mod/workspace/cache.js';
import getLocale from '@geolytix/xyz-app/mod/workspace/getLocale.js';
import { describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  getLayer: vi.fn(),
  actualGetLayer: undefined,
}));

// The getLayer proxy calls the actual getLayer unless a test changes the implementation.
vi.mock(
  '@geolytix/xyz-app/mod/workspace/getLayer.js',
  async (importOriginal) => {
    const actual = await importOriginal();
    mocks.actualGetLayer = actual.default;
    mocks.getLayer.mockImplementation(actual.default);
    return { default: mocks.getLayer };
  },
);

describe('getLocale', async () => {
  globalThis.xyzEnv = {
    TITLE: 'WORKSPACE TEST',
    WORKSPACE: 'file:./tests/assets/_workspace.json',
    LEGACY_ROLES: true,
  };

  await checkWorkspaceCache(true);

  it('locale no existe', async () => {
    const params = {
      locale: 'no_existe',
    };

    const locale = await getLocale(params);

    expect(locale instanceof Error).toBeTruthy();
  });

  it('locale with role; no user', async () => {
    const params = {
      locale: {
        template: {
          key: 'locale_a',
          src: 'file:./tests/assets/layers/template_test/locale.json',
        },
      },
    };

    const locale = await getLocale(params);

    expect(locale instanceof Error).toBeTruthy();
  });

  it('locale as string with role; user with roles', async () => {
    const params = {
      locale: 'uk',
      user: {
        roles: ['uk'],
      },
    };

    const locale = await getLocale(params);

    expect(locale.key === 'uk').toBeTruthy();
    // This default locale with the OSM layer has been merged into the UK locale which has no layers.
    expect(locale.layers.OSM).toBeTruthy();
  });

  it('locale as object with template with role; user with roles', async () => {
    const params = {
      locale: {
        template: {
          key: 'locale_a',
          src: 'file:./tests/assets/layers/template_test/locale.json',
        },
      },
      user: {
        roles: ['locale'],
      },
    };

    const locale = await getLocale(params);

    expect(locale.key === 'locale_a').toBeTruthy();
  });

  it('locale as object with 2 layers with roles; user with roles; user only has permission to one', async () => {
    const params = {
      layers: true,
      locale: {
        key: 'locale_a',
        template: {
          src: 'file:./tests/assets/layers/template_test/locale_two_layers_roles.json',
        },
      },
      user: {
        roles: ['Super'],
      },
    };

    const locale = await getLocale(params);

    // The locale.layers are returned as an array. The 'layer' key has a Super accessRole. The 'layer_b' key only has a Test accessRole and must not leak to a Super user.
    const layerKeys = locale.layers.map((layer) => layer.key);

    expect(layerKeys).toContain('layer');
    expect(layerKeys).not.toContain('layer_b');
  });

  it('resolves the locale layers concurrently in the order of the layer keys', async () => {
    const pending = new Map();

    // Each layer resolves only when the test resolves it.
    mocks.getLayer.mockImplementation(
      (params) =>
        new Promise((resolve) => {
          pending.set(params.layer, resolve);
        }),
    );

    try {
      const localePromise = getLocale({
        layers: true,
        locale: {
          key: 'concurrent_layers',
          layers: {
            layer_a: {},
            layer_b: {},
            layer_c: {},
          },
        },
      });

      // All getLayer calls must start before any layer has resolved.
      await vi.waitFor(() => {
        expect([...pending.keys()]).toEqual(
          expect.arrayContaining(['layer_a', 'layer_b', 'layer_c']),
        );
      });

      const layerKeys = [...pending.keys()];

      // Resolve in reverse order. The layer_b getLayer call returns an Error.
      for (const key of [...layerKeys].reverse()) {
        pending.get(key)(key === 'layer_b' ? new Error('No access') : { key });
      }

      const locale = await localePromise;

      expect(locale.layers.map((layer) => layer.key)).toEqual(
        layerKeys.filter((key) => key !== 'layer_b'),
      );
    } finally {
      mocks.getLayer.mockImplementation(mocks.actualGetLayer);
    }
  });

  it('nested locales with role[s]; user with first level role', async () => {
    const params = {
      locale: ['europe', 'UK_locale'],
      user: {
        roles: ['europe'],
      },
    };

    const locale = await getLocale(params);

    expect(locale instanceof Error).toBeTruthy();
  });

  it('nested locales with role[s]; user with roles array', async () => {
    const params = {
      locale: ['europe', 'UK_locale'],
      user: {
        roles: ['europe', 'UK'],
      },
    };

    const locale = await getLocale(params);

    expect(locale.name === 'europe/UK_locale').toBeTruthy();
  });

  it('nested locales with layers and role[s]; user with roles array', async () => {
    const params = {
      locale: ['europe', 'UK_locale'],
      layers: true,
      user: {
        roles: ['europe', 'UK', 'scratch_role'],
      },
    };

    const locale = await getLocale(params);

    expect(locale.layers.some((layer) => layer.key === 'Scratch')).toBeTruthy();
    expect(
      locale.layers.some((layer) => layer.key === 'restricted'),
    ).toBeFalsy();
  });

  it('nested locales with role[s]; user with nested role string', async () => {
    const params = {
      locale: ['europe', 'UK_locale'],
      user: {
        roles: ['europe.UK'],
      },
    };

    const locale = await getLocale(params);

    expect(locale.name === 'europe/UK_locale').toBeTruthy();
  });

  it('nested locales with layers and role[s]; user with nested role string', async () => {
    const params = {
      locale: ['europe', 'UK_locale'],
      layers: true,
      user: {
        roles: ['europe.UK.scratch_role.scratch_role_template'],
      },
    };

    const locale = await getLocale(params);

    const osmLayer = locale.layers.find((layer) => layer.key === 'OSM');
    expect(osmLayer.template.warn).toBeTruthy();

    const scratchLayer = locale.layers.find((layer) => layer.key === 'Scratch');

    expect(scratchLayer.name === 'SCRATCH ROLE TEMPLATE').toBeTruthy();
    expect(scratchLayer.template.warn).toBeTruthy();
  });

  it.each([
    ['a locale key', 'europe', 'europe'],
    ['a comma separated string', 'europe,UK_locale', 'europe/UK_locale'],
    [
      'an array of nested locale keys',
      ['europe', 'UK_locale'],
      'europe/UK_locale',
    ],
  ])('does not modify the locale param: %s', async (_, localeParam, name) => {
    const params = {
      locale: localeParam,
      layers: true,
      user: {
        roles: ['europe', 'UK', 'scratch_role'],
      },
    };

    const expected = structuredClone(localeParam);

    const locale = await getLocale(params);

    expect(locale.name).toBe(name);
    expect(params.locale).toBe(localeParam);
    expect(params.locale).toEqual(expected);
  });

  it('composes concurrent calls with the same params', async () => {
    const params = {
      locale: ['europe', 'UK_locale'],
      user: {
        roles: ['europe', 'UK'],
      },
    };

    const locales = await Promise.all([getLocale(params), getLocale(params)]);

    expect(locales.map((locale) => locale.name)).toEqual([
      'europe/UK_locale',
      'europe/UK_locale',
    ]);
  });
});
