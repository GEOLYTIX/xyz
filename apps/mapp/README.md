# @geolytix/mapp

The MAPP library creates interactive [Openlayers](https://openlayers.org) mapviews with layers and locations from an [XYZ](https://github.com/GEOLYTIX/xyz) API. It works without the MAPP.UI library.

The package contains the ES module bundle `dist/mapp.js`, the `dist/openlayers.js` module which imports Openlayers, their sourcemaps, and the mapview styles `dist/mapp.css`.

## Usage

The MAPP library requires Openlayers. The import assigns the library as the `mapp` global, and the package exports the same object as default export.

- Without an `ol` global, the MAPP library imports the modules of the `ol` peer dependency and assigns them as the `ol` global. The bundler or the import map of the site resolves `ol`.
- If the page has loaded `ol/dist/ol.js` as a script before the MAPP library, the library uses that `ol` global and does not import the `ol` modules.

The `ol` global has the same classes and methods in both cases.

### CDN

```html
<script src="https://cdn.jsdelivr.net/npm/ol@v10.8.0/dist/ol.js"></script>
<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/@geolytix/mapp@5.1.0/dist/mapp.css">

<script type="module">
  import mapp from 'https://cdn.jsdelivr.net/npm/@geolytix/mapp@5.1.0/dist/mapp.js';

  // The url of the XYZ instance.
  mapp.host = 'https://xyz.example.com';

  const locale = await mapp.utils.xhr(
    `${mapp.host}/api/workspace/locale?locale=example&layers=true`,
  );

  const mapview = await mapp.Mapview({
    target: document.getElementById('map'),
    locale,
  });

  await mapview.addLayer(locale.layers);
</script>
```

MAPP 5.1.1 and earlier do not import the `ol` modules and require the `ol.js` script. The `ol.js` script is one request. With a later MAPP release, a page without a bundler can use an import map in its place, but the browser then requests each Openlayers module, several hundred in total:

```html
<script type="importmap">
  { "imports": { "ol/": "https://esm.sh/ol@10.8.0/" } }
</script>
```

Only a script which imports `mapp.js` waits for the `ol` modules. A separate module script may run before the `ol` global is assigned.

### npm

```bash
npm install @geolytix/mapp ol@10.8.0
```

Pin `ol` to 10.8.0. Openlayers 10.11.0 is in the peer range, but has bugs which affect drawing and the selection of point icons and labels on MVT layers, see [#3107](https://github.com/GEOLYTIX/xyz/issues/3107).

`ol` is a peer dependency. The site installs the Openlayers version, and the bundler resolves it. The site and the MAPP library share one Openlayers instance, so a `Feature` from `ol/Feature.js` works with a MAPP layer.

Don't load the `ol.js` script in a site which also imports `ol` modules. The script is a second Openlayers instance, and features, styles and layers of one instance don't work with the other.

```js
import mapp from '@geolytix/mapp';
import '@geolytix/mapp/css';
```

The library uses a top-level await to import Openlayers. The bundler must support ES modules with top-level await.

The import has side effects. It parses the URL hooks of the page and assigns the `mapp` global.

### The XYZ host

`mapp.host` is the url of the XYZ API. In an XYZ view it is read from the `data-dir` of the document head. Outside an XYZ view it is an empty string, and requests go to `/api` on the page origin. Set `mapp.host` after the import, or pass `host` to `mapp.Mapview()`.

A page on another origin than the XYZ instance needs:

- **CORS**: the XYZ API only sets CORS headers for the origins listed in its `CORS_ORIGINS` environment variable. Credentials are never allowed, so cross-origin requests are anonymous unless they send a token. Otherwise serve the page and the XYZ instance from the same origin, eg. behind a reverse proxy.
- **Authentication**: the XYZ user cookie is `SameSite=Strict` by default, so the browser doesn't send it to the XYZ instance from a page on another site. Without the cookie, only public locales and layers are available.

### Content Security Policy

Some layer formats and utilities import modules at runtime from [esm.sh](https://esm.sh), eg. maplibre-gl, h3-js, proj4, convert and simple-statistics. A page with a Content Security Policy must allow `https://esm.sh` in its `script-src`.

### Versions

The package version is the XYZ release version. A release without MAPP library changes isn't published, so there are gaps between the versions. Prereleases are published with the `next` dist-tag.

Use the MAPP library with an XYZ instance of the same minor version.

## Development

The rest of this README is for developing the MAPP library in the [XYZ repository](https://github.com/GEOLYTIX/xyz).

The `apps/mapp` app contains the MAPP library source modules in `lib` and the styles in `css`. The MAPP.UI library is in the [MAPP.UI app](../ui/README.md). The MAPP library must not import or reference the MAPP.UI library. The code quality workflow fails if a module in `apps/mapp/lib` references `mapp.ui` or imports from the ui app.

### Build

From the repository root, build the app with Turborepo:

```bash
pnpm build --filter=@geolytix/mapp
```

Build the MAPP and MAPP.UI bundles together with:

```bash
pnpm build --filter=@geolytix/mapp --filter=@geolytix/mapp-ui
```

From `apps/mapp`, run the package build directly:

```bash
pnpm build
```

The build uses `apps/mapp/vite.config.mjs` and writes `apps/mapp/lib/mapp.mjs` as `dist/mapp.js`, and `apps/mapp/lib/openlayers.mjs` as `dist/openlayers.js`, with their sourcemaps. The `ol` modules are external. The css build writes `dist/mapp.css`. The `dist` directory is the content of the npm package, and the build empties it first.

[scripts/copyPublic.mjs](scripts/copyPublic.mjs) then copies the bundle, the sourcemap and the css into `public/js/lib` and `public/css` in the repository root for the XYZ views. The ui app also builds into `public/js/lib`.

The `dist` directory and the files in `public` are gitignored and must not be committed to a development branch. The release workflow commits the `public` files to `main` and the release tag, see [RELEASING.md](../../RELEASING.md).

To build against an environment-specific Varlock file, set the environment before running the build:

```bash
APP_ENV=production pnpm build --filter=@geolytix/mapp
```

Production SSR env injection is configured with `ssrInjectMode: 'resolved-env'`. The current build is client-only, so no SSR env blob is emitted. If an SSR build path is added and the schema enables encrypted blobs, provide `_VARLOCK_ENV_KEY` at build time and runtime.

For readable bundles during browser debugging, disable minification with `NODE_ENV=DEVELOPMENT`:

```bash
NODE_ENV=DEVELOPMENT pnpm build --filter=@geolytix/mapp
```

`NODE_ENV` is read directly by the Vite config for the minification toggle. Do not declare it in `.env.schema`, because platform-provided values should not be injected from a frozen environment.

### Openlayers module

`lib/openlayers.mjs` is generated. It imports the modules of the `ol` package and exports a namespace with the shape of the `ol` global. Generate it again after the `ol` version in the pnpm catalog has changed:

```bash
pnpm --filter=@geolytix/mapp openlayers
```

The [openlayers test](tests/openlayers.test.mjs) compares the module with the `ol/dist/ol.js` global and fails if a class or method is missing.

### CSS Bundle

The MAPP build also bundles `apps/mapp/css/_mapp.css` through `apps/mapp/vite.css.config.mjs` into `dist/mapp.css`, which is copied to `public/css/mapp.css`.

`mapp.css` only styles mapview elements like the popup, infotip, attribution and Openlayers controls. It doesn't load fonts or define the colour palette. The colour variables in `mapp.css` fall back to the default palette values. `ui.css` from the MAPP.UI app loads the fonts, the colour palette and the body styles, and a colour theme set with the ui overrides the mapp colours.

### Tests

The library tests in `tests` run the source modules in the browser against the [testhost](../../packages/testhost/README.md), see [TESTING.md](../../TESTING.md):

```bash
pnpm test:mapp
```

### Package

The npm package is checked in three steps, from `apps/mapp` after the build:

```bash
pnpm pack:check     # packs .pack/geolytix-mapp.tgz and checks it, see below
pnpm pack:install   # installs the tarball into tests-package/node_modules
pnpm test:package   # runs tests-package in the browser against the testhost
```

[scripts/pack.mjs](scripts/pack.mjs) packs the package from a staged copy with a package.json without the `devDependencies` and `scripts`. The tarball only has `dist`, the README, the licence and the package.json. The script checks:

- the tarball files, and that the packed package.json has no `workspace:` or `catalog:` specifiers and its `exports` targets are in the tarball.
- the gzipped size of `mapp.js`, `openlayers.js` and `mapp.css` against a budget, which catches eg. Openlayers bundled by mistake.
- that the source map has no absolute paths.
- the package.json fields and `exports` with [publint](https://publint.dev) `--strict`.
- `npm publish --dry-run`.

The package test runs with a published version too. `--version` takes a version or dist-tag from https://registry.npmjs.org, and `--ol` the `ol` version, eg. the lowest of the peer range. Run the script with node from `apps/mapp`, pnpm would read the options as its own:

```bash
node scripts/installPackage.mjs --version=next --ol=10.8.0
pnpm test:package
```

The [package test](tests-package/package.test.mjs) imports `@geolytix/mapp` by its name from `tests-package/node_modules` without an `ol` global, so that the package imports the installed `ol` peer dependency, sets `mapp.host` and renders the layers of a locale from the testhost.

The [MAPP Package workflow](../../.github/workflows/mapp_package.yml) runs the same steps on pull requests, but publishes the tarball to a local Verdaccio registry and installs the package from there.

The package is published to npm with the Publish MAPP workflow, see [RELEASING.md](../../RELEASING.md#publish-the-mapp-library-to-npm).

### Testview

The [testview](../../packages/testhost/README.md) serves the `apps/mapp/lib` source modules with a local XYZ process and the devdb, and creates mapviews without the MAPP.UI library:

```bash
pnpm testview
```

The [cdn view](../../packages/testhost/README.md#cdn) loads a published version from jsDelivr instead.

### Related Docs

- MAPP.UI app: [../ui/README.md](../ui/README.md)
- Root setup: [../../SETUP.md](../../SETUP.md)
- Contributor workflow: [../../DEVELOPING.md](../../DEVELOPING.md)
- Releasing and publishing: [../../RELEASING.md](../../RELEASING.md)
