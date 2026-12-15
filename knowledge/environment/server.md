---
type: Environment Variable
title: Server
description: PORT, DIR, ALIAS, XYZ_CWD, APP_ENV, VENDOR_ASSETS and the rate limit configure how the XYZ API is served.
resource: ../../apps/xyz/router.js
tags: [xyz, environment, server, deployment]
status: draft
x-xyz-variables: [PORT, DIR, ALIAS, XYZ_CWD, APP_ENV, VENDOR_ASSETS, RATE_LIMIT, RATE_LIMIT_WINDOW]
sources:
  - resource: ../../apps/xyz/router.js
  - resource: ../../apps/xyz/server.js
  - resource: ../../apps/xyz/mod/utils/processEnv.js
  - resource: ../../apps/xyz/mod/utils/reqHost.js
  - resource: ../../apps/xyz/mod/utils/vendorAssets.js
  - resource: ../../packages/vendor/vendor.mjs
  - resource: ../../apps/xyz/mod/middleware/rootRedirect.js
  - resource: ../../apps/xyz/tests/mod/utils/processEnv.test.mjs
---
# Server

| Variable | Default | Purpose |
|---|---|---|
| `PORT` | `3000` | Port the Express server listens on. |
| `DIR` | empty | Path prefix for every route, eg. `/geo`. |
| `ALIAS` | request host | Public host name used to build absolute URLs. |
| `XYZ_CWD` | repository root | Directory for local files and keys. |
| `APP_ENV` | none | Deployment environment name, eg. `development`. |
| `VENDOR_ASSETS` | none | `true` serves third party libraries from `public/vendor`. |
| `RATE_LIMIT` | `1000` | Requests per window per client. |
| `RATE_LIMIT_WINDOW` | `60000` | Rate limit window in milliseconds. |

## Paths and hosts

`DIR` mounts the API and the static `public` files under a common
prefix, eg. `DIR=/geo` serves the API at `/geo/api/...`. `processEnv.js` adds a
leading slash and removes a trailing slash, so `geo/` becomes `/geo`. When the
server uses the root redirect middleware, as `server.js` does, a request to `/`
redirects to `DIR`. Session cookies are scoped to `DIR` unless `COOKIE_PROPS`
is set.

`ALIAS` replaces the request host in the absolute URLs the user modules build,
eg. the links in registration and verification emails. Set it when XYZ runs
behind a proxy or a custom domain. A request from `localhost` always uses
`http://` and the request host; any other uses `https://`.

`XYZ_CWD` is the root for local paths: `file:` workspace and template sources,
the `public` directory, `SECRET_KEY` and `SIGN_*` key files.
`processEnv.js` defaults it to the repository root, not the process working
directory.

## Runtime

`PORT` only applies when the server starts itself. In a Vercel deployment the
platform serves the exported app and `PORT` is ignored.

`APP_ENV=development` stops browsers caching the static CSS and fonts outside
Vercel, so style changes show on reload. Telemetry reports `APP_ENV` as the
deployment environment when Vercel does not provide one.

The rate limit applies to every request through the router, including static
files, with standard `RateLimit` response headers. It counts per `req.ip`.
XYZ does not set the Express `trust proxy` option, so behind a proxy which
Express does not trust, all clients may share one limit.

## Third party libraries

Views, MAPP and plugins load libraries from public CDNs, eg. Openlayers from
`cdn.jsdelivr.net` and Chart.js from `esm.sh`. Set `VENDOR_ASSETS=true` when the
network of a client blocks these hosts. The view API then replaces the CDN URLs
in a view with copies in `public/vendor`, and adds an import map which redirects
the imports of MAPP and plugins, so plugins do not need to change.

Build the copies with `pnpm build --filter=@geolytix/xyz-vendor`;
`pnpm deploy:vercel` includes the build. They are sent as immutable with
`s-maxage`, so the Vercel CDN stores them.

- Only the exact URLs in `packages/vendor/vendor.mjs` are redirected. Add the
  URL there, and the version in its `package.json`, when a plugin or view
  requests another library or version. An unlisted URL still loads from the CDN.
- An import map only applies to module imports. Load a script with
  `mapp.utils.scriptElement()`, and resolve a stylesheet URL with
  `import.meta.resolve(url)`.
- Google Maps must be loaded from `maps.googleapis.com`, and API requests, tiles
  and icons are not redirected.
