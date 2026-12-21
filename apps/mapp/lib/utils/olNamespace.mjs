/**
### /utils/olNamespace

The module exports a default method to create the Openlayers namespace from the ES modules of the `ol` package.

@module /utils/olNamespace
*/

/**
@function olNamespace

@description
The `ol` global from `ol/dist/ol.js` has the default export of a module at the module path, eg. `ol.geom.Polygon`. The named exports are properties of the path, eg. `ol.proj.transform`, or of the class, eg. `ol.geom.Polygon.fromExtent`.

A parent path must be before its children in the modules object. The module of a child path replaces an export of the parent with the same name, eg. the `ol/interaction/defaults.js` module replaces the `defaults` method from `ol/interaction.js`. The method is `ol.interaction.defaults.defaults`, the same as in the global.

@param {Object} modules The ES modules by their path in the ol package, without the file extension.
@returns {Object} The ol namespace.
*/
export default function olNamespace(modules) {
  const namespace = {};

  for (const [path, module] of Object.entries(modules)) {
    const { default: defaultExport, ...namedExports } = module;

    const keys = path.split('/');
    const key = keys.pop();

    let parent = namespace;

    for (const parentKey of keys) {
      // Not every directory has a module with its name, eg. ol/renderer.
      parent[parentKey] ??= {};
      parent = parent[parentKey];
    }

    parent[key] = defaultExport
      ? Object.assign(defaultExport, namedExports)
      : namedExports;
  }

  namespace.VERSION = namespace.util.VERSION;
  namespace.getUid = namespace.util.getUid;

  return namespace;
}
