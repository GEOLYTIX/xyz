import { describe, expect, it } from 'vitest';
import workspaceCache from '../../../mod/workspace/cache.js';
import composeObj, {
  collectQueryTemplates,
} from '../../../mod/workspace/composeObj.js';

globalThis.xyzEnv = {
  WORKSPACE: 'file:./tests/assets/_workspace.json',
};

describe('composeObj', async () => {
  it('get layer with template from workspace', async () => {
    const obj = {
      template: {
        src: 'file:./tests/assets/layers/template_test/layer.json',
      },
    };

    const layer = await composeObj(obj);

    expect(Object.hasOwn(layer, 'style')).toBeTruthy();
  });

  it('object with bogus template', async () => {
    const obj = {
      template: 'bogus',
    };

    const response = await composeObj(obj);

    expect(response instanceof Error).toBeTruthy();
  });

  it('object with nested object template string', async () => {
    const obj = {
      nested: {
        template: 'bogus',
      },
    };

    const response = await composeObj(obj);

    expect(response.nested.template).toBeTruthy();
  });

  it('object with nested object bogus template property', async () => {
    const obj = {
      nested: {
        template: {
          src: 'bogus',
        },
      },
    };

    const response = await composeObj(obj);

    expect(response.nested.template.warn.length).toEqual(1);
  });

  it('object with nested object templates property not an array', async () => {
    const obj = {
      nested: {
        templates: 'not an array',
      },
    };

    const response = await composeObj(obj);

    expect(response.nested.warn.length).toEqual(1);
  });

  it('exclude_props in layer.template', async () => {
    const obj = {
      template: {
        src: 'file:./tests/assets/layers/template_test/layer.json',
        exclude_props: ['style'],
      },
    };

    const layer = await composeObj(obj);

    expect(Object.hasOwn(layer, 'style')).toBeFalsy();
  });

  it('include_props in layer.template', async () => {
    const obj = {
      template: {
        src: 'file:./tests/assets/layers/template_test/layer.json',
        include_props: ['style'],
      },
    };

    const layer = await composeObj(obj);

    expect(Object.hasOwn(layer, 'style')).toBeTruthy();
  });

  it('exclude_props of the object filter its template', async () => {
    const obj = {
      template: {
        src: 'file:./tests/assets/layers/template_test/layer.json',
      },
      exclude_props: ['style', 'draw'],
    };

    const layer = await composeObj(obj);

    expect(Object.hasOwn(layer, 'style')).toBeFalsy();
    expect(Object.hasOwn(layer, 'draw')).toBeFalsy();
    expect(layer.format).toBe('wkt');
  });

  it('include_props of the object filter its templates', async () => {
    const obj = {
      templates: [
        { src: 'file:./tests/assets/layers/template_test/layer.json' },
      ],
      include_props: ['format', 'missing'],
    };

    const layer = await composeObj(obj);

    expect(layer.format).toBe('wkt');
    expect(Object.hasOwn(layer, 'style')).toBeFalsy();
    // A listed property which the template does not have is not added.
    expect(Object.hasOwn(layer, 'missing')).toBeFalsy();
  });

  it('include_props keep the role of a template in the templates array', async () => {
    const obj = {
      include_props: ['secret'],
      templates: [{ role: 'analyst', secret: 'restricted' }],
    };

    const response = await composeObj(obj, { roles: [] });

    expect(Object.hasOwn(response, 'secret')).toBe(false);

    const analyst = await composeObj(
      {
        include_props: ['secret'],
        templates: [{ role: 'analyst', secret: 'restricted' }],
      },
      { roles: ['analyst'] },
    );

    expect(analyst.secret).toBe('restricted');
  });

  it('exclude_props keep the role of a prototype template', async () => {
    const obj = {
      exclude_props: ['role'],
      template: { role: 'analyst', secret: 'restricted' },
    };

    const response = await composeObj(obj, { roles: [] });

    expect(response instanceof Error).toBe(true);
  });

  it('include_props keep the roles of a template', async () => {
    const template = () => ({
      shared: 'open',
      roles: { analyst: { secret: 'restricted' } },
    });

    const user = await composeObj(
      { include_props: ['shared'], templates: [template()] },
      { roles: [] },
    );

    expect(user.shared).toBe('open');
    expect(Object.hasOwn(user, 'secret')).toBe(false);

    const analyst = await composeObj(
      { include_props: ['shared'], templates: [template()] },
      { roles: ['analyst'] },
    );

    expect(analyst.secret).toBe('restricted');
  });

  it('include_props of an object do not filter its own role objects', async () => {
    const obj = () => ({
      include_props: ['shared'],
      templates: [{ shared: 'open', hidden: 'filtered' }],
      roles: { analyst: { secret: 'restricted' } },
    });

    const analyst = await composeObj(obj(), { roles: ['analyst'] });

    expect(analyst.shared).toBe('open');
    expect(Object.hasOwn(analyst, 'hidden')).toBe(false);
    expect(analyst.secret).toBe('restricted');
  });

  it('exclude_props of an object do not filter its own role objects', async () => {
    const analyst = await composeObj(
      {
        exclude_props: ['secret'],
        templates: [{ shared: 'open', secret: 'filtered' }],
        roles: { analyst: { secret: 'restricted' } },
      },
      { roles: ['analyst'] },
    );

    expect(analyst.shared).toBe('open');
    expect(analyst.secret).toBe('restricted');
  });

  it('include_props of an object do not filter the role objects of its prototype', async () => {
    const analyst = await composeObj(
      {
        include_props: ['shared'],
        template: {
          shared: 'open',
          hidden: 'filtered',
          roles: { analyst: { secret: 'restricted' } },
        },
      },
      { roles: ['analyst'] },
    );

    expect(analyst.shared).toBe('open');
    expect(Object.hasOwn(analyst, 'hidden')).toBe(false);
    expect(analyst.secret).toBe('restricted');
  });

  it('exclude_props of an object filter the nested templates of its templates', async () => {
    const layer = await composeObj({
      exclude_props: ['draw'],
      templates: [{ templates: [{ format: 'wkt', draw: { point: true } }] }],
    });

    expect(layer.format).toBe('wkt');
    expect(Object.hasOwn(layer, 'draw')).toBe(false);
  });

  it('include_props of an object filter the nested templates of its templates', async () => {
    const layer = await composeObj({
      include_props: ['format'],
      templates: [{ templates: [{ format: 'wkt', draw: { point: true } }] }],
    });

    expect(layer.format).toBe('wkt');
    expect(Object.hasOwn(layer, 'draw')).toBe(false);
  });

  it('include_props of a template keep the nested templates of the template', async () => {
    const layer = await composeObj({
      templates: [
        {
          include_props: ['format'],
          draw: { point: true },
          templates: [{ table: 'nested' }],
        },
      ],
    });

    expect(Object.hasOwn(layer, 'draw')).toBe(false);
    expect(layer.table).toBe('nested');
  });

  it('exclude_props of an object do not filter the role objects of a nested template', async () => {
    const analyst = await composeObj(
      {
        exclude_props: ['secret'],
        templates: [
          {
            templates: [
              {
                secret: 'filtered',
                roles: { analyst: { secret: 'restricted' } },
              },
            ],
          },
        ],
      },
      { roles: ['analyst'] },
    );

    expect(analyst.secret).toBe('restricted');
  });

  it('a template flag which is not an object is not a query template', async () => {
    const obj = {
      infoj: [
        { field: 'a', template: true },
        { field: 'b', template: null },
        { field: 'c', template: 'c' },
      ],
    };

    const layer = await composeObj(obj);

    expect(layer.infoj.map((entry) => entry.template)).toEqual([
      true,
      null,
      'c',
    ]);
  });

  it('roles object without roles', async () => {
    const obj = {
      root: true,
      roles: {
        foo: null,
      },
    };

    const response = await composeObj(obj);

    expect(response instanceof Error).toBeTruthy();
  });

  it('nested templates with roles object without roles', async () => {
    const obj = {
      root: true,
      templates: [
        {
          roles: {
            foo: null,
          },
        },
      ],
    };

    const response = await composeObj(obj);

    expect(response.warn?.length === 1).toBeTruthy();
  });

  it('nested roles object without roles', async () => {
    const obj = {
      root: true,
      nested: {
        nested: true,
        roles: {
          foo: null,
        },
      },
    };

    const response = await composeObj(obj);

    expect(response.root).toBeTruthy();
    expect(response.nested).toBeFalsy();
  });

  it('array with roles object without roles', async () => {
    const obj = {
      root: true,
      arr: [
        {
          arr: 'first',
          roles: {
            first: null,
          },
        },
        {
          arr: 'second',
          roles: {
            second: null,
          },
        },
      ],
    };

    const no_roles = await composeObj(obj);

    expect(no_roles.root).toBeTruthy();
    expect(no_roles.arr.length === 0).toBeTruthy();
  });

  it('roles object with roles', async () => {
    const obj = {
      roles: {
        foo: {
          check: true,
        },
      },
    };

    const with_roles = await composeObj(obj, { roles: ['foo'] });

    expect(with_roles.check === true).toBeTruthy();
  });

  it('* accessRole', async () => {
    const obj = {
      roles: {
        '*': {
          check: true,
        },
      },
    };

    const with_roles = await composeObj(obj, { roles: ['foo'] });

    expect(with_roles.check === true).toBeTruthy();
  });

  it('merge roles in template', async () => {
    const obj = {
      roles: {
        foo: null,
      },
      template: {
        src: 'file:./tests/assets/layers/template_test/roles_object.json',
      },
    };

    // Access to the layer should be granted because the user has the "foo" role.
    const layer = await composeObj(obj, { roles: ['foo', 'alpha'] });

    expect(layer.name === 'Test Alpha').toBeTruthy();
    expect(layer.infoj.length).toEqual(2);
  });

  it('obj with nested templates in template and roles', async () => {
    const obj = {
      parentRoles: ['locale', undefined],
      template: {
        src: 'file:./tests/assets/layers/template_test/nested_templates.json',
      },
    };

    const roles = [
      'locale',
      'locale.layer_a',
      'locale.layer_a.draw_point',
      'locale.layer_a.draw_circle',
    ];

    const layer = await composeObj(obj, { roles });

    expect(layer.draw?.point).toBeTruthy();
    expect(layer.draw?.circle).toBeTruthy();
    expect(layer.err?.length === 1).toBeTruthy();
  });

  it('templates with 4 levels of nesting with roles', async () => {
    const obj = {
      parentRoles: ['locale'],
      template: {
        src: 'file:./tests/assets/layers/template_test/nested_templates.json',
      },
    };

    const roles = [
      'locale',
      'locale.layer_a',
      'locale.layer_a.draw_point',
      'locale.layer_a.draw_point.nested_draw_point',
      'locale.layer_a.draw_circle',
    ];

    const layer = await composeObj(obj, { roles });

    expect(layer.draw?.point).toBeTruthy();
    expect(layer.draw?.circle).toBeTruthy();
    expect(layer.name === 'Nested Draw Point').toBeTruthy();
  });

  it('roles object with roles which do not match the accessRoles', async () => {
    const obj = {
      root: true,
      restricted: 'restricted value',
      roles: {
        access_role: true,
      },
    };

    // The user holds a role but not one of the accessRoles in the roles object.
    const response = await composeObj(obj, { roles: ['some_other_role'] });

    expect(response instanceof Error).toBeTruthy();
  });

  it('root roles object with object role values only; user without the role', async () => {
    const obj = {
      root: true,
      roles: {
        Test: {
          name: 'Test',
        },
      },
    };

    // The root obj is gated by every role key. The object role value must not leak the obj to a user without the Test role.
    const response = await composeObj(obj, { roles: ['Super'] });

    expect(response instanceof Error).toBeTruthy();
  });

  it('nested roles object with object role values only; user without the role', async () => {
    const obj = {
      root: true,
      nested: {
        nested: true,
        roles: {
          Test: {
            skipEntry: true,
          },
        },
      },
    };

    // A nested obj is not gated by an object role value. The nested obj remains visible without the role specific property.
    const response = await composeObj(obj, { roles: ['Super'] });

    expect(response.nested.nested).toBeTruthy();
    expect(response.nested.skipEntry).toBeFalsy();
  });

  it('nested roles object with roles which do not match the accessRoles', async () => {
    const obj = {
      root: true,
      nested: {
        restricted: 'restricted value',
        roles: {
          admin: true,
        },
      },
    };

    // The user holds a role but not one of the accessRoles in the nested roles object.
    const response = await composeObj(obj, { roles: ['some_other_role'] });

    expect(response.root).toBeTruthy();
    expect(response.nested).toBeFalsy();
  });

  it('nested roles object with query template', async () => {
    const obj = {
      classList: 'expanded',
      hover: {
        template: {
          key: 'oppscan_hover',
          src: '${CLIENT}/italy/queries/oppscan_dt_hover.sql',
        },
        roles: {
          Franchisee: {
            query: 'oppscan_hover_franchisee',
            display: true,
            hidden: true,
            template: {
              key: 'oppscan_hover_franchisee',
              src: '${TEMPLATES}/yum/tools/find_opportunity/queries/oppscan_hover_franchisee.sql',
            },
          },
        },
        query: 'oppscan_hover',
        hidden: true,

        display: true,
      },
    };

    // The user holds a role but not one of the accessRoles in the nested roles object.
    const response = await composeObj(obj, { roles: ['Franchisee'] });

    expect(response.hover.query).toEqual('oppscan_hover_franchisee');
    expect(response.hover.template).toBeFalsy();
  });

  it('templates from src nested in template and templates modifying an array of objects with roles', async () => {
    // The template adds one additional entry to the infoj from a nested templates array.
    // The templates array on the object itself adds another additional entry to the infoj array, so the final infoj array should have 5 entries (as the original has 2 entries).
    const obj = {
      template: {
        src: 'file:./tests/assets/layers/template_test/layer_with_nested_templates.json',
      },
      templates: [
        {
          src: 'file:./tests/assets/layers/template_test/layer_with_nested_templates_infoj_query_entry.json',
        },
        {
          src: 'file:./tests/assets/layers/template_test/layer_with_nested_templates_infoj_addition_two.json',
        },
      ],
    };

    const response = await composeObj(obj);

    expect(response.infoj.length).toEqual(5);
  });

  it('templates from src nested in template and templates modifying an array of objects with role', async () => {
    // The template adds one additional entry to the infoj from a nested templates array.
    // The templates array on the object itself adds another additional entry to the infoj array, so the final infoj array should have 5 entries (as the original has 2 entries).
    const obj = {
      template: {
        src: 'file:./tests/assets/layers/template_test/layer_with_nested_templates.json',
      },
      templates: [
        {
          src: 'file:./tests/assets/layers/template_test/layer_with_nested_templates_infoj_query_entry_role.json',
        },
        {
          src: 'file:./tests/assets/layers/template_test/layer_with_nested_templates_infoj_addition_two.json',
        },
      ],
    };

    const response = await composeObj(obj);

    expect(response.infoj.length).toEqual(5);
  });

  it('templates nested in templates modifying an array of objects', async () => {
    const obj = {
      infoj: [
        {
          a: true,
        },
      ],
      template: {
        templates: [
          {
            infoj: [
              {
                b: true,
              },
            ],
          },
        ],
      },
      templates: [
        {
          infoj: [
            {
              c: true,
            },
          ],
        },
      ],
    };

    const response = await composeObj(obj);

    expect(response.infoj.length).toEqual(3);
  });

  describe('query templates of role restricted objects (#3008)', () => {
    // An infoj entry which lists its query template before its roles.
    const entry = (key) => ({
      field: 'secret',
      query: key,
      template: { key, template: 'SELECT secret FROM example.secrets' },
      roles: { analyst: true },
    });

    const registered = async (key) =>
      Object.hasOwn((await workspaceCache()).templates, key);

    it('are not registered for a user without the role', async () => {
      const layer = await composeObj(
        { infoj: [entry('secret_no_role')] },
        { roles: ['other'] },
      );

      expect(layer.infoj).toEqual([]);
      expect(await registered('secret_no_role')).toBe(false);
    });

    it('are not registered if a parent object is denied', async () => {
      const layer = await composeObj(
        {
          nested: {
            infoj: [{ ...entry('secret_parent'), roles: undefined }],
            roles: { analyst: true },
          },
        },
        { roles: ['other'] },
      );

      expect(layer.nested).toBeUndefined();
      expect(await registered('secret_parent')).toBe(false);
    });

    it('are not registered if the root object is denied', async () => {
      const layer = await composeObj(
        {
          infoj: [{ ...entry('secret_root'), roles: undefined }],
          roles: { analyst: true },
        },
        { roles: ['other'] },
      );

      expect(layer).toBeInstanceOf(Error);
      expect(await registered('secret_root')).toBe(false);
    });

    it('are registered for a user with the role', async () => {
      const layer = await composeObj(
        { infoj: [entry('secret_role')] },
        { roles: ['analyst'] },
      );

      expect(layer.infoj.length).toEqual(1);
      expect(await registered('secret_role')).toBe(true);
    });

    it('are not registered by a composition with role checks bypassed', async () => {
      await composeObj({ infoj: [entry('secret_admin')] }, { roles: true });

      expect(await registered('secret_admin')).toBe(false);
    });

    it('are collected in the templates of a collectQueryTemplates store', async () => {
      const templates = {};

      await collectQueryTemplates(templates, () =>
        composeObj({ infoj: [entry('secret_store')] }, { roles: true }),
      );

      expect(templates.secret_store).toMatchObject({
        _type: 'template',
        template: 'SELECT secret FROM example.secrets',
      });
      expect(await registered('secret_store')).toBe(false);
    });
  });
});
