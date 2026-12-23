import getKeyMethod from '@geolytix/xyz-app/mod/workspace/_workspace.js';
import checkWorkspaceCache from '@geolytix/xyz-app/mod/workspace/cache.js';
import { createMocks } from 'node-mocks-http';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  getLocale: vi.fn(),
  actualGetLocale: undefined,
}));

// The getLocale proxy calls the actual getLocale unless a test changes the implementation.
vi.mock(
  '@geolytix/xyz-app/mod/workspace/getLocale.js',
  async (importOriginal) => {
    const actual = await importOriginal();
    mocks.actualGetLocale = actual.default;
    mocks.getLocale.mockImplementation(actual.default);
    return { default: mocks.getLocale };
  },
);

/**
Holds the getLocale calls which match the predicate until the test resolves them. Other calls are passed to the actual getLocale.

@param {Function} predicate Returns true for the params of a held call.
@returns {Map} The resolve functions of held calls keyed by the locale param.
*/
function holdGetLocale(predicate) {
  const pending = new Map();

  mocks.getLocale.mockImplementation((params, parentLocale) => {
    if (!predicate(params)) {
      return mocks.actualGetLocale(params, parentLocale);
    }

    return new Promise((resolve) => {
      pending.set(params.locale, resolve);
    });
  });

  return pending;
}

//Assigning console.error to a property to restore original function with.
const originalConsole = console.error;

//erros from test so we can assert on them and not get polute the console.
const mockErrors = [];

beforeAll(() => {
  //Changing the console.error function to push to our local collection of messages.
  console.error = (message) => {
    mockErrors.push(message);
  };
});

afterAll(() => {
  console.error = originalConsole;
});

describe('workspace', () => {
  it('should throw error if workspace is not accessible', async () => {
    globalThis.xyzEnv = {
      WORKSPACE: 'file:bar.json',
    };

    const first = await checkWorkspaceCache();

    expect(first.error === true).toBeTruthy();

    const second = await checkWorkspaceCache();

    expect(second.error === true).toBeTruthy();
  });
});

describe('getKeyMethod', () => {
  beforeAll(async () => {
    globalThis.xyzEnv = {
      WORKSPACE: 'file:./tests/assets/_workspace.json',
    };

    await checkWorkspaceCache(true);
  });

  it('layer', async () => {
    const { req, res } = createMocks({
      params: {
        key: 'layer',
        layer: 'OSM',
      },
    });

    await getKeyMethod(req, res);

    const layer = res._getData();

    expect(layer.key === 'OSM').toBeTruthy();
  });

  it('locale', async () => {
    const { req, res } = createMocks({
      params: {
        key: 'locale',
      },
    });

    await getKeyMethod(req, res);

    const locale = res._getData();

    expect(locale.layers.OSM).toBeTruthy();
  });

  it('scopes without admin privileges', async () => {
    const { req, res } = createMocks({
      params: {
        key: 'scopes',
      },
    });

    await getKeyMethod(req, res);

    expect(res.statusCode).toEqual(403);
  });

  it('Invalid key param', async () => {
    const { req, res } = createMocks({
      params: {
        key: 'foo',
      },
    });

    await getKeyMethod(req, res);

    expect(res.statusCode).toEqual(400);
  });
});

describe('workspace: locale only', () => {
  beforeAll(async () => {
    globalThis.xyzEnv = {
      WORKSPACE: 'file:./tests/assets/workspace_locale.json',
    };

    await checkWorkspaceCache(true);
  });

  it('empty roles array', async () => {
    const { req, res } = createMocks({
      params: {
        key: 'scopes',
        user: {
          admin: true,
        },
      },
    });

    await getKeyMethod(req, res);

    const roles = res._getData();

    expect(roles.length).toEqual(0);
  });
});

describe('workspace: roles_object_workspace', () => {
  beforeAll(async () => {
    globalThis.xyzEnv = {
      WORKSPACE: 'file:./tests/assets/roles_object_workspace.json',
    };

    await checkWorkspaceCache(true);
  });

  it('roles objects should not create dot notation roles', async () => {
    const { req, res } = createMocks({
      params: {
        key: 'scopes',
        user: {
          admin: true,
        },
      },
    });

    await getKeyMethod(req, res);

    const roles = res._getData();

    expect(roles).toEqual([
      'A',
      'GeoBurger',
      'GeoCoffee',
      'pol',
      'Standard',
      'Super',
      'uk',
    ]);
  });
});

describe('workspace: sibling_workspace', () => {
  beforeAll(async () => {
    globalThis.xyzEnv = {
      TITLE: 'WORKSPACE TEST',
      WORKSPACE: 'file:./tests/assets/nested_roles/sibling_workspace.json',
    };

    await checkWorkspaceCache(true);
  });

  it('scopes: nested locale roles should not leak into sibling templates', async () => {
    const { req, res } = createMocks({
      params: {
        key: 'scopes',
        user: {
          admin: true,
        },
      },
    });

    await getKeyMethod(req, res);

    const roles = res._getData();

    const expectedRoles = [
      'uk',
      'uk.brand_a',
      'uk.brand_b',
      'uk.demographics',
      'uk.nested',
      'uk.stores',
    ];

    expect(roles).toEqual(expectedRoles);
  });
});

describe('workspace: nested_roles/workspace', () => {
  beforeAll(async () => {
    globalThis.xyzEnv = {
      TITLE: 'WORKSPACE TEST',
      WORKSPACE: 'file:./tests/assets/nested_roles/workspace.json',
    };

    await checkWorkspaceCache(true);
  });

  it('scopes: nested locales with nested roles', async () => {
    const expectedRoles = [
      'another_role',
      'germany',
      'germany.globalvista',
      'germany.globalvista.another_role',
      'germany.globalvista.OBJ_ROLE',
      'germany.globalvista.TEMPLATE_ROLE',
      'OBJ_ROLE',
      'TEMPLATE_ROLE',
      'uk',
      'uk.coremarkets',
      'uk.coremarkets.brand_a',
      'uk.coremarkets.brand_a.OBJ_ROLE',
      'uk.coremarkets.brand_a.TEMPLATE_ROLE',
      'uk.coremarkets.brand_b',
      'uk.coremarkets.brand_b.OBJ_ROLE',
      'uk.coremarkets.brand_b.TEMPLATE_ROLE',
      'uk.coremarkets.OBJ_ROLE',
      'uk.coremarkets.TEMPLATE_ROLE',
      'uk.globalvista',
      'uk.globalvista.OBJ_ROLE',
      'uk.globalvista.TEMPLATE_ROLE',
      'uk.OBJ_ROLE',
      'uk.TEMPLATE_ROLE',
      'uk.test',
    ];

    const { req, res } = createMocks({
      params: {
        key: 'scopes',
        user: {
          admin: true,
        },
      },
    });

    await getKeyMethod(req, res);

    const roles = res._getData();

    expect(roles).toEqual(expectedRoles);
  });

  it('scopes: nested locales with nested roles treeview', async () => {
    const { req, res } = createMocks({
      params: {
        key: 'scopes',
        tree: true,
        user: {
          admin: true,
        },
      },
    });

    // The scopes tree keys are sorted like the scopes array.
    const expectedRolesTree = {
      another_role: {},
      germany: {
        globalvista: {
          another_role: {},
          OBJ_ROLE: {},
          TEMPLATE_ROLE: {},
        },
      },
      OBJ_ROLE: {},
      TEMPLATE_ROLE: {},
      uk: {
        coremarkets: {
          brand_a: {
            OBJ_ROLE: {},
            TEMPLATE_ROLE: {},
          },
          brand_b: {
            OBJ_ROLE: {},
            TEMPLATE_ROLE: {},
          },
          OBJ_ROLE: {},
          TEMPLATE_ROLE: {},
        },
        globalvista: {
          OBJ_ROLE: {},
          TEMPLATE_ROLE: {},
        },
        OBJ_ROLE: {},
        TEMPLATE_ROLE: {},
        test: {},
      },
    };

    await getKeyMethod(req, res);

    const scopesTree = res._getData();

    expect(JSON.stringify(scopesTree)).toBe(JSON.stringify(expectedRolesTree));
  });

  it('locale: anonymous access denied for restricted locale', async () => {
    const { req, res } = createMocks({
      params: {
        key: 'locale',
        locale: 'germany',
      },
    });

    await getKeyMethod(req, res);

    expect(res.statusCode).toEqual(400);
  });

  it('layer: anonymous access denied for restricted layer', async () => {
    const { req, res } = createMocks({
      params: {
        key: 'layer',
        layer: 'OSM_GERMANY',
        locale: 'germany',
      },
    });

    await getKeyMethod(req, res);

    expect(res.statusCode).toEqual(400);
  });

  it('layer: authorized user accessing inherited role layer', async () => {
    const { req, res } = createMocks({
      params: {
        key: 'layer',
        layer: 'OSM_GERMANY',
        locale: 'germany',
        user: {
          roles: ['germany'],
        },
      },
    });

    await getKeyMethod(req, res);

    expect(res.statusCode).toEqual(200);
  });

  it('locales: access to parent with nested role', async () => {
    const { req, res } = createMocks({
      params: {
        key: 'locales',
        user: {
          roles: ['germany.globalvista'],
        },
      },
    });

    await getKeyMethod(req, res);

    const locales = res._getData();

    expect(locales.find((l) => l.key === 'germany')).toBeTruthy();
    expect(locales.find((l) => l.key === 'uk')).toBeFalsy();
  });

  it('locales: list for restricted locales; user with nested role', async () => {
    const { req, res } = createMocks({
      params: {
        key: 'locales', // Requesting list of locales
        user: {
          roles: ['uk.coremarkets.brand_b'],
        },
      },
    });

    await getKeyMethod(req, res);

    const locale = res._getData();

    const expectedLocales = [
      {
        key: 'uk',
        name: 'uk',
        locales: [
          'globalvista_template',
          'coremarkets_template',
          'no_role_locale',
        ],
      },
    ];

    expect(expectedLocales).toEqual(locale);

    // Germany should NOT be in the list
    const germany = locale.find((l) => l.key === 'germany');
    expect(!germany).toBeTruthy();
  });

  it('locales: list nested locales in restricted locale without roles', async () => {
    const { req, res } = createMocks({
      params: {
        key: 'locales',
        locale: 'uk',
      },
    });

    await getKeyMethod(req, res);

    expect(res.statusCode).toEqual(400);
  });

  it('locales: list nested locales', async () => {
    const { req, res } = createMocks({
      params: {
        key: 'locales',
        locale: 'uk',
        user: {
          roles: ['uk.coremarkets'],
        },
      },
    });

    await getKeyMethod(req, res);

    const locales = res._getData();

    expect(Array.isArray(locales)).toBeTruthy();
    expect(
      locales.find((locale) => locale.key === 'uk,coremarkets_template'),
    ).toBeTruthy();
    expect(
      locales.find((locale) => locale.key === 'uk,no_role_locale'),
    ).toBeTruthy();
  });

  it('locales: list nested locales where there are none', async () => {
    const { req, res } = createMocks({
      params: {
        key: 'locales',
        locale: 'uk,globalvista_template',
        user: {
          roles: ['uk.globalvista'],
        },
      },
    });

    await getKeyMethod(req, res);

    const locales = res._getData();

    expect(locales.length === 0).toBeTruthy();
  });

  it('locales: list nested locales in nested locale', async () => {
    const { req, res } = createMocks({
      params: {
        key: 'locales',
        locale: 'uk,coremarkets_template',
        user: {
          roles: ['uk.coremarkets'],
        },
      },
    });

    await getKeyMethod(req, res);

    const locales = res._getData();

    // no accessible nested locales in coremarkets_template
    expect(locales.length === 0).toBeTruthy();
  });

  it('locales: composes the locales concurrently in the order of the locale keys', async () => {
    const workspace = await checkWorkspaceCache();
    const localeKeys = Object.keys(workspace.locales);

    const pending = holdGetLocale((params) =>
      localeKeys.includes(params.locale),
    );

    try {
      const { req, res } = createMocks({
        params: {
          key: 'locales',
          user: { roles: true },
        },
      });

      const response = getKeyMethod(req, res);

      // All getLocale calls must start before any locale has resolved.
      await vi.waitFor(() => {
        expect([...pending.keys()].sort()).toEqual([...localeKeys].sort());
      });

      // Resolve in reverse order. The first locale returns an Error.
      for (const key of [...localeKeys].reverse()) {
        pending.get(key)(
          key === localeKeys[0] ? new Error('No access') : { key, name: key },
        );
      }

      await response;

      expect(res._getData().map((locale) => locale.key)).toEqual(
        localeKeys.slice(1),
      );
    } finally {
      mocks.getLocale.mockImplementation(mocks.actualGetLocale);
    }
  });

  it('locales: composes the nested locales concurrently in the order of the locale.locales', async () => {
    const nestedKeys = [
      'globalvista_template',
      'coremarkets_template',
      'no_role_locale',
    ];

    const pending = holdGetLocale((params) =>
      nestedKeys.includes(params.locale),
    );

    try {
      const { req, res } = createMocks({
        params: {
          key: 'locales',
          locale: 'uk',
          user: { roles: true },
        },
      });

      const response = getKeyMethod(req, res);

      await vi.waitFor(() => {
        expect([...pending.keys()].sort()).toEqual([...nestedKeys].sort());
      });

      // Resolve in reverse order. The coremarkets_template returns an Error.
      for (const key of [...nestedKeys].reverse()) {
        pending.get(key)(
          key === 'coremarkets_template'
            ? new Error('No access')
            : { keys: ['uk', key], name: `uk/${key}` },
        );
      }

      await response;

      expect(res._getData().map((locale) => locale.key)).toEqual([
        'uk,globalvista_template',
        'uk,no_role_locale',
      ]);
    } finally {
      mocks.getLocale.mockImplementation(mocks.actualGetLocale);
    }
  });

  it('compose: locales in depth first order of the locale keys', async () => {
    const { req, res } = createMocks({
      params: {
        key: 'compose',
        user: {
          admin: true,
        },
      },
    });

    await getKeyMethod(req, res);

    const composedWorkspace = res._getData();

    // The key order of the composed locales must be stable for the checksum.
    expect(Object.keys(composedWorkspace.locales)).toEqual([
      'germany',
      'germany,globalvista_template',
      'uk',
      'uk,globalvista_template',
      'uk,coremarkets_template',
      'uk,coremarkets_template,brand_a_template',
      'uk,coremarkets_template,brand_b_template',
      'uk,no_role_locale',
      'foo_locale',
    ]);
  });

  it('locale: should not see a locale without the correct role', async () => {
    const { req, res } = createMocks({
      params: {
        key: 'locale',
        locale: ['germany', 'globalvista_template'],
        user: {
          roles: ['germany'],
        },
      },
    });

    await getKeyMethod(req, res);

    const code = res.statusCode;

    expect(code).toEqual(400);
  });
});

it('test admin access', async () => {
  const { req, res } = createMocks({
    params: {
      key: 'test',
    },
  });

  await getKeyMethod(req, res);

  res._getData();

  expect(res.statusCode).toEqual(403);
});

describe('workspace: errs', () => {
  beforeAll(async () => {
    globalThis.xyzEnv = {
      TITLE: 'WORKSPACE TEST',
      WORKSPACE: 'file:./tests/assets/test_workspace.json',
      CUSTOM_TEMPLATES: 'missing_file.json',
    };

    await checkWorkspaceCache(true);
  });

  it('test: template errors and composition warnings', async () => {
    const { req, res } = createMocks({
      params: {
        key: 'test',
        user: {
          admin: true,
        },
      },
    });

    await getKeyMethod(req, res);

    const testResult = res._getData();

    expect(testResult.negatedRoles.length).toEqual(2);

    expect(testResult.negatedRoles).toEqual(
      testResult.negatedRoles.sort((a, b) => a.localeCompare(b)),
    );

    expect(testResult.srcErr.length).toEqual(3);

    expect(testResult.srcErr).toEqual(
      testResult.srcErr.sort((a, b) => a.localeCompare(b)),
    );

    expect(testResult.templateWarn.length).toEqual(1);

    expect(testResult.templateWarn).toEqual(
      testResult.templateWarn.sort((a, b) => a.localeCompare(b)),
    );
  });

  it('compose workspace denied', async () => {
    const { req, res } = createMocks({
      params: {
        key: 'compose',
      },
    });

    await getKeyMethod(req, res);

    res._getData();

    expect(res.statusCode).toEqual(403);
  });

  it('compose workspace locales', async () => {
    const { req, res } = createMocks({
      params: {
        key: 'compose',
        user: {
          admin: true,
        },
      },
    });

    await getKeyMethod(req, res);

    const composedWorkspace = res._getData();

    expect(Object.keys(composedWorkspace.locales).length).toEqual(3);
  });

  it('templates denied', async () => {
    const { req, res } = createMocks({
      params: {
        key: 'templates',
      },
    });

    await getKeyMethod(req, res);

    expect(res.statusCode).toEqual(403);
  });

  it('templates', async () => {
    const { req, res } = createMocks({
      params: {
        key: 'templates',
        user: {
          admin: true,
        },
      },
    });

    await getKeyMethod(req, res);

    const workspace = await checkWorkspaceCache();

    const { query_template, ...templates } = res._getData();

    expect(res.statusCode).toEqual(200);
    expect(templates).toEqual(workspace.templates);

    // The inline query template is listed, but not registered in the cached workspace by the admin composition.
    expect(query_template).toMatchObject({ _type: 'template' });
    expect(workspace.templates.query_template).toBeUndefined();
  });

  it('Gone roles', async () => {
    const { req, res } = createMocks({
      params: {
        key: 'roles',
      },
    });

    await getKeyMethod(req, res);

    res._getData();

    expect(res.statusCode).toEqual(410);
  });
});
