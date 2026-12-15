---
type: Environment Variable
title: Workspace source and cache
description: WORKSPACE selects the JSON workspace, WORKSPACE_AGE controls cache expiry, PROVIDER_CONCURRENCY limits source requests and PROVIDER_TIMEOUT aborts stalled ones.
resource: ../../apps/xyz/mod/workspace/cache.js
tags: [xyz, environment, workspace]
status: draft
x-xyz-variables: [WORKSPACE, WORKSPACE_AGE, PROVIDER_CONCURRENCY, PROVIDER_TIMEOUT]
sources:
  - resource: https://github.com/GEOLYTIX/xyz/wiki/Process-Environment/3fc379b7ada42dff57f19e9f28694868e5a17cac
    x-xyz-revision: 3fc379b7ada42dff57f19e9f28694868e5a17cac
  - resource: ../../apps/xyz/mod/utils/processEnv.js
  - resource: ../../apps/xyz/mod/provider/getSrc.js
  - resource: ../../apps/xyz/mod/provider/file.js
  - resource: ../../apps/xyz/mod/workspace/cache.js
  - resource: ../../apps/xyz/tests/mod/workspace/cache.test.mjs
---
# Workspace source and cache

`WORKSPACE` identifies the JSON document loaded by the XYZ workspace cache.
`processEnv.js` copies environment values into `xyzEnv`; it does not supply a
default WORKSPACE source. Configure it using the environment setup described in
[local development](../deployment/local-development.md).

The source prefix selects a provider. The current provider registry includes
`file:`, `https:` and `cloudfront:`, plus signer providers derived from `SIGN_*`
keys. There is no built-in `http:` provider.

```dotenv
WORKSPACE=file:/public/workspace.json
WORKSPACE_AGE=3600000
```

`public/workspace.json` is the minimal workspace in the repository, used by
[local development](../deployment/local-development.md). Local file paths are resolved relative to
`xyzEnv.XYZ_CWD`, which `processEnv.js` sets to the `XYZ_CWD` variable or the
repository root. A workspace describes
[default and named locales](../workspace/locales.md).

## Cache behavior

`WORKSPACE_AGE` defaults to `3600000` milliseconds, one hour. The cache compares
elapsed time against its numeric value when checked. A value of `0` expires the
cache on every check; the string `'0'` survives the environment defaulting step.
The `force` argument to `checkWorkspaceCache` also triggers a rebuild.

Rebuilding clears the provider source cache before fetching the workspace. A
failed fetch resets the cached promise so a later call can retry. Consult the
[cache implementation](../../apps/xyz/mod/workspace/cache.js) and
[tests](../../apps/xyz/tests/mod/workspace/cache.test.mjs) before altering this
behavior. Keep credentials out of workspace examples and source URLs.

## Source request concurrency

Sources load lazily after a rebuild: the first locale requests fetch the
templates they compose. Layers and sibling locales are composed concurrently,
and the admin `compose`, `test` and `scopes` methods request every source of
a nesting depth at once. `PROVIDER_CONCURRENCY` limits the provider requests
in flight; further requests wait in order. Invalid or non-positive values
use the default of `12`. A provider request never waits for another source,
so the limit cannot deadlock nested composition.

`PROVIDER_TIMEOUT` aborts an `https:`, `cloudfront:` or `SIGN_*` request after
the given milliseconds, default `30000`. Without it, a host which accepts the
connection but does not answer would hold a slot for minutes, and once every
slot is held, all other source requests in the process wait, including
`file:` sources and other workspaces. An aborted source resolves to an error,
like a failed request. Invalid or non-positive values use the default.

The default comes from cold-cache benchmarks of large remote workspaces (16
to 27 locales, 100 to 200 templates, 30 to 210 CloudFront requests). Times
fell up to about 8 concurrent requests and were flat from 8 to 16. Above
16, request latency grew with no faster overall time, and unbounded `compose`
was 15 to 35% slower than 12. Lower the value if a source host throttles;
raise it only after measuring.
