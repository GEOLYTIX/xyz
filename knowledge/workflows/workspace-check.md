---
type: Guide
title: Deployment workspace check
description: Compose a deployment workspace offline with an XYZ release, validate what it serves against the strict schema, and test that each role gets a workspace whose queries the XYZ API accepts; run it before deploying a workspace.
tags: [workspace, validation, workflow, roles, deployment]
status: draft
resource: ../../utils/knowledge/workspace.mjs
sources:
  - resource: ../../utils/knowledge/workspace.test.mjs
  - resource: ../../utils/knowledge/compose.mjs
  - id: bundles
    resource: ../../utils/knowledge/schema.mjs
  - resource: ../../utils/knowledge/fixtures/deployment/client/workspace.json
  - resource: ../../utils/knowledge/fixtures/deployment/deployment.env
  - id: envreplace
    resource: ../../apps/xyz/mod/utils/envReplace.js
  - id: file
    resource: ../../apps/xyz/mod/provider/file.js
  - id: template
    resource: ../../apps/xyz/mod/workspace/getTemplate.js
  - id: scopes
    resource: ../../apps/xyz/mod/workspace/scopes.js
  - resource: https://github.com/GEOLYTIX/xyz/issues/3204
---
# Deployment workspace check

A deployment workspace is mostly templates. Its layers and locales come from
`template` and `templates`, its sources from `${NAME}` variables, and role
objects merge per user, so the raw file says little about what the XYZ API
serves. `pnpm workspace:check` composes the workspace with the XYZ API's own
workspace modules, checks the result, and tests each role. The schema checks of
[knowledge checks](checks.md) apply before composition. This check applies them
to what MAPP receives.

```bash
pnpm workspace:check <workspace.json> [--env <file>] [--cwd <dir>] [--roles <role[+role]>,...] [--knowledge <dir>]... [--json]
```

Run it from an XYZ checkout of the release which the deployment runs, eg. a
worktree of the release tag, so the composition and the schema are that
release's. Paths are relative to the directory the command is started from.

## Sources

The XYZ API replaces `${NAME}` in a `src` with the `SRC_NAME` environment
variable.[^envreplace] The env file maps each `SRC_*` key to a local folder
with a `file:` path, eg. `SRC_TEMPLATES=file:./templates`. `file:` paths
resolve from the XYZ_CWD,[^file] which is the folder of the env file, or
`--cwd`. `LEGACY_ROLES` is read too, since it changes which scopes a user's
roles grant;[^scopes] set it as the deployment does. Of the `DBS_*` keys only
the names are read, to check the `dbs` of the queries; without any, the `dbs`
is not checked. `SIGN_*` and other keys are ignored, so the same env file can
serve a local XYZ server.

No remote source is fetched. An `https:` or signed source is reported as a
`source` error, and each layer or locale which needs it as a `compose`
error. A `${NAME}` without a `SRC_NAME` key names the key to set.

The XYZ API imports a `module` template when a query requests it or an object
merges it.[^template] The check runs no deployment code: it reports such a
merge as an error, and tests only the access to a module query.

## Plugin knowledge

The schema is built from the concepts of the checkout. A plugin key, eg.
`locale.screenshot`, is `undocumented` unless a plugin bundle documents it.
`--knowledge` adds the `x-xyz-keys` of a further bundle: the folder which holds
its `knowledge` folder, eg. the plugin version folder `../xyz_plugins/v5.0.0`,
or the `knowledge` folder itself. Repeat it for more bundles. A bundle only
adds keys: a key which the core or an earlier bundle documents keeps its
concept.[^bundles] A finding on a plugin key names the plugin concept by its
path from the checkout, eg. `../xyz_plugins/v5.0.0/knowledge/screenshot.md`.
The plugin test workspace of an
[xyz_plugins](https://github.com/GEOLYTIX/xyz_plugins) checkout next to this
one passes with `../xyz_plugins/tests/workspaces/v5.json --cwd . --knowledge
../xyz_plugins/v5.0.0`; `--cwd .` since its templates are relative to XYZ.

## Findings

Findings are grouped by `key`, in which the name of a map entry is `*`, eg.
`layer.style.themes.*.type`, since a template repeats a key in many locales. A
group has a `severity`, `rule`, `key`, `message`, the `concept` which owns the
key, if any, the `count` of places, and up to five `paths` as examples:

| Rule | Severity | Meaning |
| --- | --- | --- |
| `source` | error | A source could not be loaded. |
| `compose` | error | A locale or layer failed to compose, eg. a missing template. |
| `schema` | error | A composed value fails the strict schema, eg. its type or pattern. |
| `required` | error | A composed locale or layer lacks a required key; its concept says how to set it, eg. [`dataview`](../workspace/dataview-renderers.md#migrating-a-missing-dataview). |
| `undocumented` | error | No concept documents the key. It is a v4 key no v5 module reads, a plugin key without `--knowledge`, or a key the bundle lacks. |
| `xyz` | error or warning | An `err` or `warn` entry of the composition. |
| `deprecated` | warning | A concept marks the key deprecated, and names its successor. |
| `format` | warning | The key is only read for other layer formats. |

The text lists the `undocumented` keys on their own, one line for each key, as
the missing knowledge, and the other findings after them.

The schema checks the admin composition, which merges the role objects of
every role.

The command exits with 1 if there is an error, if a query fails for a role, or
if a role listed with `--roles` gets no locale.

## Roles

The check then tests each role: it composes what a user with the role gets, and
passes its queries to the XYZ API's query handler, without a database. See
[role check](role-check.md).

## Not covered

- Remote sources.
- Plugin bundles which are not passed with `--knowledge`. How a deployment
  names its plugin bundles is open
  ([#3199](https://github.com/GEOLYTIX/xyz/issues/3199)).

# Examples

Shortened output for the fixture, whose folders `deployment.env` maps:

```bash
pnpm workspace:check utils/knowledge/fixtures/deployment/client/workspace.json \
  --env utils/knowledge/fixtures/deployment/deployment.env --roles europe
```

```text
Roles: what a logged in user with each role gets, and their queries
  no roles  2 FAILED, 2 locales, 2 layers, 6 queries passed, 2 not tested
  europe    2 FAILED, 2 locales, 4 layers, 10 queries passed, 2 not tested

Failed queries:
  retail_points: layer.dataviews.*.query store_sizes: Access to the object … denied. …
      2 places, eg. locales.uk.layers.retail_points.dataviews.sizes.query
      for every role which is tested
…
Missing knowledge: 1 key which no concept documents
(key, number of places, first place)
  layer.declutter  1  locales.admin.layers.countries.declutter

2 other errors in 3 places
  …
```

[^bundles]: schema.mjs buildSchema
[^envreplace]: utils/envReplace.js
[^file]: provider/file.js
[^template]: workspace/getTemplate.js moduleTemplate
[^scopes]: workspace/scopes.js checkScope
