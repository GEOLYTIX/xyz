---
type: Guide
title: Authoring
description: What MAPP plugins are, how locale and layer keys run them, how the mapview loads plugin modules, and how to author and version one; use when adding a plugin or a tool that the core libraries do not have.
resource: ../../apps/mapp/lib/utils/loadPlugins.mjs
tags: [plugins, mapp, ui, guide]
status: draft
sources:
  - id: wiki
    resource: https://github.com/GEOLYTIX/xyz/wiki/Plugins/3fc379b7ada42dff57f19e9f28694868e5a17cac
    x-xyz-revision: 3fc379b7ada42dff57f19e9f28694868e5a17cac
  - id: load
    resource: ../../apps/mapp/lib/utils/loadPlugins.mjs
  - id: mapview
    resource: ../../apps/mapp/lib/mapview/_mapview.mjs
  - id: layer
    resource: ../../apps/mapp/lib/layer/decorate.mjs
  - id: core
    resource: ../../apps/mapp/lib/plugins/_plugins.mjs
  - id: ui
    resource: ../../apps/ui/lib/plugins/_plugins.mjs
  - id: version
    resource: ../../apps/mapp/lib/utils/versionCheck.mjs
  - id: esm
    resource: ../../apps/mapp/lib/utils/esmImport.mjs
  - id: finish
    resource: ../../apps/mapp/lib/mapview/interactions/finish.mjs
  - resource: ../../apps/mapp/lib/location/decorate.mjs
  - resource: ../../apps/ui/lib/ui.mjs
  - resource: ../../apps/ui/lib/layers/view.mjs
  - resource: ../../apps/ui/lib/locations/infoj.mjs
  - resource: ../../apps/mapp/tests/utils/loadPlugins.test.mjs
  - resource: ../../apps/mapp/tests/plugins
  - resource: ../../apps/ui/tests/plugins
  - id: public
    resource: https://github.com/GEOLYTIX/mapp/tree/main/plugins
  - resource: ../../apps/ui/tests/locations/infoj.test.mjs
---
# Authoring

A plugin is a function in `mapp.plugins`. A workspace turns it on with a
key of the same name; the key's value is the plugin's configuration. The
configuration keys are documented in
[locale plugins](../workspace/locale/plugins.md).

## Kinds of plugin

- **Locale plugins** run once per mapview, as `plugin(locale[key], mapview)`,
  for every locale key which names a plugin.[^mapview] They add buttons to
  `mapview.mapButton`, panels, or behaviour.
- **Layer plugins** run as `plugin(layer)` in `mapp.layer.decorate` for every
  layer key which names a plugin.[^layer] The layer view does not exist yet.
- **Extensions** are not in `mapp.plugins`. A module adds a method to a
  registry, eg. a layer format to `mapp.layer.formats` or an entry type to
  `mapp.ui.locations.entries`, or replaces a MAPP method; the tabulator and
  chartjs plugins add dataview renderers to `mapp.ui.utils`. See
  [extension points](extension-points.md) for every registry.

Built in are `consent`, `layer_order` and `svg_templates` from
`apps/mapp/lib/plugins`,[^core] and the ui plugins, eg. `zoomBtn`, `login`,
`fullscreen`, which `ui.js` adds to `mapp.plugins`.[^ui]

## Loading and running

`mapp.Mapview` loads and runs plugins only when `locale.syncPlugins` is not
empty or the locale has `svgTemplates`.[^mapview] Then:

1. `layer.plugins` URLs are merged into `locale.plugins`, without duplicates.
2. With the mapview option `loadPlugins: true` (or an array of endings),
   `mapp.utils.loadPlugins(locale.plugins)` imports each URL.[^load]
3. The `syncPlugins` keys run one after another, in order, even without a
   locale key; their configuration is then `undefined`.
4. All other locale keys which name a plugin run in parallel.

`loadPlugins` imports only URLs ending in `.js` or `.mjs`. A URL without
`http` is resolved against the page origin, not `mapp.host`. A module which
fails to load is logged and skipped; the promise always resolves. A plugin
which throws is logged and does not stop the mapview. The XYZ API replaces
`${NAME}` in `locale.plugins` with the `SRC_NAME` variable.

## Authoring a plugin

A plugin module assigns its method on import; `loadPlugins` does not
register exports. A minimal locale plugin which adds a button:

```js
// home_button.js
mapp.utils.versionCheck('5.1') || console.warn('home_button needs MAPP v5.1');

mapp.plugins.home_button = (config = {}, mapview) => {
  if (!mapview.mapButton) return;

  mapview.mapButton.append(mapp.utils.html.node`
    <button title=${config.title || mapp.dictionary.home || 'Home'}
      onclick=${() => mapview.Map.getView().setZoom(config.z || 2)}>
      <span class="notranslate material-symbols-outlined">home`);
};
```

```json
"plugins": ["${PLUGINS}/home_button.js"],
"home_button": { "title": "Back to start", "z": 6 }
```

- `mapp.utils.versionCheck(v)` is true when `mapp.version` is `v` or newer.[^version]
- Import third party modules with `mapp.utils.esmImport('name@version')`
  from esm.sh, not at the top of the plugin.[^esm]
- Read texts from `mapp.dictionary`. Store per user state with
  `mapp.utils.userIndexedDB`.
- A plugin which needs another one first, eg. `posthog` after `consent`,
  is listed after it in `syncPlugins`.

## Plugin repositories

[GEOLYTIX/mapp/plugins](https://github.com/GEOLYTIX/mapp/tree/main/plugins)
is the public home of shared plugins, eg. tabulator, chartjs, the isoline
and routing plugins, and measure_distance.[^public] Many were written for
earlier MAPP versions; check a plugin against the MAPP version of the
deployment before using it.

Serve plugins from a path which names the MAPP version they were written
for, eg. `v5.0.0/`, so a workspace pins the version its deployment runs.

## Pitfalls

- A key which names a plugin runs it, whether meant or not. A layer key and
  a locale key with the same name call the plugin with different arguments.
- `mapp.layer` methods with the layer key's name run too, before the plugin.
- A URL with a query string, eg. `plugin.js?v=2`, is not loaded.
- A plugin URL runs in every user's browser; list only sources the
  deployment controls.
- A plugin which assigns its own `mapview.interaction` calls
  `mapview.interactions.finish()` first, not `mapview.interaction.finish()`.
  It also finishes an interaction which the finished interaction's callback
  started.[^finish] It returns `false` if an interaction is still current
  after a cycle of callbacks, and while the user confirms to discard a
  changed location geometry; `finish(retry)` calls `retry` once confirmed.
  The plugin then does not assign its own, nor set its button `active`.
  The plugin's `finish` removes only its own listeners and deletes
  `mapview.interaction` only while it is still current.
- A plugin locks a location view with `location.lock(id)` and calls the
  returned `release` in `finally`; a render removes the `disabled` class.
  Saving or closing the location keeps a plugin interaction; see
  [location editing](../workspace/location/editing.md#while-saving).

[^mapview]: mapview/_mapview.mjs mapviewPromise and executePlugin
[^layer]: layer/decorate.mjs
[^core]: plugins/_plugins.mjs
[^ui]: ui plugins/_plugins.mjs and ui.mjs
[^load]: utils/loadPlugins.mjs
[^version]: utils/versionCheck.mjs
[^esm]: utils/esmImport.mjs
[^finish]: mapview/interactions/finish.mjs
[^public]: GEOLYTIX/mapp plugins directory
