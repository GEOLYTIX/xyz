---
type: Guide
title: "@geolytix/mapp package"
description: Using the MAPP library from npm or a CDN in a site that is not an XYZ view - Openlayers as a peer dependency or global, mapp.host, CORS_ORIGINS, cookies, CSP and version matching; use when embedding MAPP elsewhere or changing what the package ships.
resource: ../../apps/mapp/package.json
tags: [mapp, npm, cdn, cors, architecture]
status: draft
sources:
  - id: readme
    resource: ../../apps/mapp/README.md
  - id: entry
    resource: ../../apps/mapp/lib/mapp.mjs
  - id: openlayers
    resource: ../../apps/mapp/lib/openlayers.mjs
  - id: cors
    resource: ../../apps/xyz/mod/middleware/cors.js
  - id: env
    resource: ../../apps/xyz/mod/utils/processEnv.js
  - id: auth
    resource: ../../apps/xyz/mod/user/auth.js
  - id: esm
    resource: ../../apps/mapp/lib/utils/esmImport.mjs
  - id: mapview
    resource: ../../apps/mapp/lib/mapview/_mapview.mjs
  - id: default
    resource: ../../public/views/_default.html
  - resource: ../../apps/xyz/tests/mod/middleware/cors.test.mjs
  - resource: ../../apps/mapp/tests-package/package.test.mjs
  - resource: ../../apps/mapp/scripts/pack.mjs
  - resource: ../../RELEASING.md
---
# @geolytix/mapp package

The MAPP library is published to npm as `@geolytix/mapp` so that sites which
are not XYZ views can render XYZ layers. The [package README](../../apps/mapp/README.md)
is its npm page and has the install and usage snippets; this concept adds
the context across the [XYZ API](xyz-api.md) boundary. MAPP.UI is not
published; see [MAPP.UI](mapp-ui.md).

## What the package is

- `dist/mapp.js` (ES module bundle), `dist/openlayers.js` (the `ol` imports,
  loaded by `mapp.js` on demand), their sourcemaps, and `dist/mapp.css`,
  exported as `@geolytix/mapp` and `@geolytix/mapp/css`.[^readme]
- The import has side effects: it parses the URL hooks and assigns the `mapp`
  global. The default export is the same object.[^entry]
- The same bundle is served by XYZ as `public/js/lib/mapp.js`. An XYZ view
  and an npm site run the same code; only the host setup differs.

## Openlayers

MAPP, MAPP.UI and the plugins read Openlayers from the `ol` global. The entry
module makes sure that it exists:[^entry]

- **An `ol.js` script was loaded before MAPP.** MAPP keeps that global and
  imports nothing. The default view loads `public/js/lib/ol.js`, which the
  MAPP build copies from `ol/dist`, so it needs no CDN.[^default]
- **There is no `ol` global.** MAPP imports `openlayers.js`, which imports the
  modules of the `ol` peer dependency, and assigns them as `ol`. The namespace
  has the shape of the `ol/dist/ol.js` global, so `ol.source[name]` lookups
  and plugins work without changes.[^openlayers]

`ol` is never bundled. In an npm site the bundler resolves it, and the site
controls the version within the peer range. Without a bundler the page needs an
import map for `ol/`, or the script.

- The site and MAPP must share one instance. A page which loads the `ol.js`
  script and also imports `ol` modules has two, and their features, styles and
  layers don't work with each other.
- MAPP waits for the modules with a top-level await. A script which imports
  `mapp.js` can use `ol` directly. A separate module script after
  `<script type="module" src="mapp.js">` does not wait: there, `mapp` exists
  but `ol` may not, unless it awaits `import('…/mapp.js')` first.
- An import map costs several hundred requests. The default view maps `ol/`
  to `esm.sh` only as a backup, and `olScript()` last loads jsDelivr `ol.js`.
- MAPP warns if `ol` can't be resolved, or is older than the version it
  expects. Bundling `ol` into the package is caught by the size budget in
  [pack.mjs](../../apps/mapp/scripts/pack.mjs).
- `lib/openlayers.mjs` is generated. Run
  `pnpm --filter=@geolytix/mapp openlayers` after an `ol` version change.

## The XYZ host

`mapp.host` is the XYZ base URL. In an XYZ view it comes from the head's
`data-dir`; elsewhere it is empty, and requests go to `/api` on the page's
origin. Set `mapp.host` after the import, or pass `host` to
`mapp.Mapview()`; a mapview without `host` uses `mapp.host`.[^mapview]

## Cross-origin pages

A page on another origin than XYZ needs the XYZ instance to allow it:

- **CORS.** Set `CORS_ORIGINS` on the XYZ instance to a comma separated list
  of origins, or `*`. The [cors middleware](../../apps/xyz/mod/middleware/cors.js)
  then answers preflights and sets `Access-Control-Allow-Origin` for those
  origins; credentials are never allowed.[^cors] Same-origin hosting, eg.
  behind a reverse proxy, needs no CORS.
- **Cookies.** The user cookie defaults to `SameSite=Strict` (`COOKIE_PROPS`),
  so the browser does not send it from another site.[^env] A cross-origin
  page is anonymous: it sees only locales and layers without role
  restrictions, and a `PRIVATE` instance redirects it to the login.
  Restricted data needs same-origin hosting or a token.
- **Tokens.** A request which sends a token explicitly, as an `Authorization`
  header or `token` param, is authenticated as the token's owner, also
  cross-origin.[^cors] Treat a token in a page like any credential.

## Content Security Policy

Some layer formats and utilities import modules at runtime from `esm.sh`,
eg. maplibre-gl, h3-js, proj4. A page with a CSP must allow
`https://esm.sh` in `script-src`.[^esm]

## Versions

- The package version is the XYZ release version, set by the version bump
  with the root and `mapp.mjs` versions; see [Monorepo](monorepo.md#versions).
- Releases without MAPP changes are not published, so versions have gaps.
  Prereleases use the `next` dist-tag.
- Use the package with an XYZ instance of the same minor version. The
  request params and the workspace keys MAPP sends must match what that XYZ
  version accepts.

## Where to change

- Package contents and checks: `apps/mapp/package.json` (`files`, `exports`,
  `peerDependencies`) and [scripts/pack.mjs](../../apps/mapp/scripts/pack.mjs).
  Keep the README usage sections in step; it is the npm page.
- Cross-origin behaviour: the cors middleware and its
  [tests](../../apps/xyz/tests/mod/middleware/cors.test.mjs).
- Publishing: the Publish MAPP workflow; see
  [Publishing the @geolytix/mapp package](../deployment/mapp-publishing.md).

## Tests

[tests-package/package.test.mjs](../../apps/mapp/tests-package/package.test.mjs)
installs the packed tarball, imports it without an `ol` global, sets
`mapp.host` to the testhost and renders a locale, the way an npm site does.
[openlayers.test.mjs](../../apps/mapp/tests/openlayers.test.mjs) compares the
imported namespace with the `ol/dist/ol.js` global. The MAPP Package
workflow runs it on pull requests through a local Verdaccio registry.

[^readme]: apps/mapp/README.md
[^entry]: apps/mapp/lib/mapp.mjs
[^openlayers]: apps/mapp/lib/openlayers.mjs
[^cors]: apps/xyz/mod/middleware/cors.js
[^env]: apps/xyz/mod/utils/processEnv.js
[^esm]: apps/mapp/lib/utils/esmImport.mjs
[^mapview]: apps/mapp/lib/mapview/_mapview.mjs
[^default]: public/views/_default.html
