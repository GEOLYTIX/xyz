# @geolytix/xyz-testhost

A local XYZ host for browser tests and test views of the MAPP library and, later, the MAPP.UI library.

The host starts an in-memory [devdb](../devdb/README.md) PGlite database and the XYZ API with a workspace file. It serves the MAPP source modules, so no build is required.

| Path | Content |
|---|---|
| `/views/{view}/` | The test views in [views/](views/) |
| `/mapp/lib` | `apps/mapp/lib` source modules |
| `/mapp/css` | `apps/mapp/css` source stylesheets |
| `/ol/dist` | `dist` of the `ol` dev dependency of `apps/mapp` |
| `/api` | The XYZ API with the host workspace |

The package is listed in `.vercelignore` like devdb and is never deployed.

The host sets the `RATE_LIMIT` of the XYZ API to 1,000,000 requests per window. A test suite sends all its requests from one client, and the default limit of 1000 requests per minute would reject requests with HTTP 429 once a suite grows past it.

## Run

```bash
pnpm testview                     # http://127.0.0.1:3001/views/testview/
pnpm testview --port=3002
pnpm testview --query-delay=1000
pnpm testview --workspace=apps/mapp/tests/workspaces/_workspace.json   # http://127.0.0.1:3001/views/locale/?locale=smoke
```

| Argument | Environment variable | Default |
|---|---|---|
| `--port` | `TESTHOST_PORT` | `3001` |
| `--query-delay` | `TESTHOST_QUERY_DELAY` | `0` |
| `--workspace` | `TESTHOST_WORKSPACE` | [workspaces/testview.json](workspaces/testview.json) |

The `--query-delay` delays the `/api/query` responses by the given milliseconds. With cached tiles and delayed layer data a view must not be ready until the layer data has loaded.

The workspace path is relative to the directory the command was run from. Changes to the workspace file apply without a restart.

## Use in Vitest

`globalSetup.js` starts a host on a free port for the run with the workspace from `TESTHOST_WORKSPACE`, and stops it afterwards:

```js
// vitest.config.mjs
process.env.TESTHOST_WORKSPACE = fileURLToPath(
  new URL('./tests/workspaces/_workspace.json', import.meta.url),
);

export default defineConfig({
  test: {
    globalSetup: ['@geolytix/xyz-testhost/globalSetup'],
    hookTimeout: 60000,
  },
});
```

The host url is provided as `inject('XYZ_HOST')` and `process.env.XYZ_HOST`. The devdb connection string is provided as `inject('DEVDB')`.

`startHost()` from [index.js](index.js) can also be called directly. It can only be called once per process, because the XYZ modules create the xyzEnv and the database pools when they are imported.

## Workspaces

The [workspaces/](workspaces/) directory holds workspaces for the testhost views and for checking bugs and features of a pull request, eg. `workspaces/bug_2988.json`:

```bash
pnpm testview --workspace=packages/testhost/workspaces/bug_2988.json
```

Open a locale of the workspace in the [locale view](#locale), eg. `/views/locale/?locale=bug_2988`.

Workspaces use the `DEVDB` connection and the devdb seed tables. Add new seed files to devdb for data a workspace needs.

The test suites of the libraries keep their workspaces next to the tests, eg. [apps/mapp/tests/workspaces](../../apps/mapp/tests/workspaces/).

## Source modules

The XYZ views, eg. the default view at `/view`, load the built bundles `public/js/lib/mapp.js` and `ui.js`, the Openlayers script `public/js/lib/ol.js` and the stylesheets `public/css/mapp.css` and `ui.css`. The testhost redirects these urls to the MAPP and MAPP.UI source modules and stylesheets, which it serves at `/mapp/lib`, `/mapp/css`, `/ui/lib` and `/ui/css`, and to `ol/dist/ol.js` of the `ol` dev dependency at `/ol/dist`. The views run the current source without a build.

## Vector tiles

The devdb PostGIS is compiled without protobuf-c, so `ST_AsMVT` and `ST_AsMVTGeom` raise an error. The testhost replaces the core `mvt` query template through the `CUSTOM_TEMPLATES` with the [testhost mvt template](templates/mvt.js). The template has the layer, fields and filter of the core template and returns the features with their GeoJSON geometry in tile pixel coordinates. The [mvtEncode](mvtEncode.js) middleware encodes the rows with [vt-pbf](https://github.com/mapbox/vt-pbf) as vector tile.

MVT layers of any workspace served by the testhost request their tiles through the XYZ API as usual. The tests cover the MAPP mvt format, not the SQL of the core mvt template.

## Test views

Each folder in [views/](views/) is a test view, served at `/views/{folder}/`. A view imports modules from `/mapp/lib`, except the cdn view, and fetches from `/api`. More complex views with scripts for specific MAPP API processes can be added as new folders.

### locale

The [locale view](views/locale/) creates a mapview for any locale of the workspace served by the host, eg. `/views/locale/?locale=smoke`. The root url redirects to the locale view if the host serves a workspace other than the testview workspace.

The mapview fits the extent of the vector features if the locale has no view. The scroll wheel zooms the map to check the layer behaviour on pan and zoom. The panel lists the layers with their feature count and a checkbox to show or hide them. The base map is the `osm` layer from the [osm template](workspaces/templates/osm.json) in the default locale of the workspace. It has `display: false`, so the tests don't request tiles, and is shown with its checkbox in the panel.

The mapview is assigned to `window.mapview`. `document.body.dataset.ready` is set once the mapview has rendered.

### testview

The testview requires the locale and layers of the default workspace. It doesn't work with other workspaces.

The [testview](views/testview/) loads Openlayers and the MAPP library and creates 4 mapviews with the [workspaces/testview.json](workspaces/testview.json) locale. Each mapview has the `osm` base layer from the [osm template](workspaces/templates/osm.json) and one themed layer from the devdb seed tables.

| Mapview | Table | Theme |
|---|---|---|
| `locations_categorized` | `example.locations` | categorized on `category` |
| `locations_graduated` | `example.locations` | graduated on `id` |
| `features_categorized` | `example.features` | categorized on `category` with `count` distribution |
| `features_distributed` | `example.features` | distributed on `id` |

The decorated mapviews are assigned to `window.testviews` by mapview key. `document.body.dataset.ready` is set once every mapview has rendered, so a browser test can wait for `body[data-ready]` before it makes assertions.

Openlayers is loaded from the jsdelivr CDN, the same version as the default view.

### cdn

The [cdn view](views/cdn/) loads the published `@geolytix/mapp` package from the jsDelivr CDN instead of the `/mapp/lib` source modules. It checks a published version the way a page outside of XYZ uses the MAPP library, eg. after a release with the [Publish MAPP workflow](../../RELEASING.md#publish-the-mapp-library-to-npm).

The version or dist-tag is read from the `version` URL parameter. The default is `latest`.

```bash
pnpm testview   # http://127.0.0.1:3001/views/cdn/?version=next
```

The view has no `data-dir`, so the `mapp.host` is set to the testhost origin after the import. The view creates one mapview with the `osm` base layer and the `locations_categorized` layer of the testview workspace, and sets `document.body.dataset.ready` once the mapview has rendered.

### importmap

The [importmap view](views/importmap/) runs the [testview](#testview) without the `ol.js` script. Its import map resolves `ol/` to `https://esm.sh/ol@10.8.0/`, so the MAPP library imports the `ol` modules and assigns them as the `ol` global. It checks the import fallback of the MAPP library in a page without a bundler.

```bash
pnpm testview   # http://127.0.0.1:3001/views/importmap/
```

The browser requests each Openlayers module from esm.sh, several hundred in total, where the testview requests the `ol.js` script once.
