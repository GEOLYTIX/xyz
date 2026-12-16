---
type: Guide
title: Deployment workspace check
description: Compose a deployment workspace offline with an XYZ release, validate what it serves against the strict schema, and report template scopes and what each role gets; run it before deploying a workspace.
tags: [workspace, validation, workflow, roles, deployment]
status: draft
resource: ../../utils/knowledge/workspace.mjs
sources:
  - resource: ../../utils/knowledge/workspace.test.mjs
  - resource: ../../utils/knowledge/compose.mjs
  - resource: ../../utils/knowledge/fixtures/deployment/client/workspace.json
  - resource: ../../utils/knowledge/fixtures/deployment/deployment.env
  - id: envreplace
    resource: ../../apps/xyz/mod/utils/envReplace.js
  - id: file
    resource: ../../apps/xyz/mod/provider/file.js
  - id: compose
    resource: ../../apps/xyz/mod/workspace/composeObj.js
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
workspace modules and checks the result. The schema checks of
[knowledge checks](checks.md) apply before composition. This check applies them
to what MAPP receives.

```bash
pnpm workspace:check <workspace.json> [--env <file>] [--cwd <dir>] [--roles <role[+role]>,...] [--json]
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
roles grant;[^scopes] set it as the deployment does. `DBS_*`, `SIGN_*` and
other keys are ignored, so the same env file can serve a local XYZ server.

No remote source is fetched. An `https:` or signed source is reported as a
`source` error, and each layer or locale which needs it as a `compose`
error. A `${NAME}` without a `SRC_NAME` key names the key to set.

Only the source of a `module` query template is checked. The XYZ API imports it
when a query requests it or an object merges it.[^template] The check rejects
the import, so no deployment code runs, and reports such a merge as an error.

## Findings

Each finding has a `severity`, `rule`, `path`, `message`, and the `concept`
which owns the key, if any:

| Rule | Severity | Meaning |
| --- | --- | --- |
| `source` | error | A source could not be loaded. |
| `compose` | error | A locale or layer failed to compose, eg. a missing template. |
| `schema` | error | A composed value fails the strict schema, eg. its type or pattern. |
| `required` | error | A composed locale or layer lacks a required key. |
| `undocumented` | error | No concept documents the key. It is a v4 key no v5 module reads, a plugin key, or a key the bundle lacks. |
| `xyz` | error or warning | An `err` or `warn` entry of the composition. |
| `deprecated` | warning | A concept marks the key deprecated, and names its successor. |
| `format` | warning | The key is only read for other layer formats. |

The schema checks the admin composition, which merges the role objects of
every role. A nested locale repeats the findings of its parent's layers under
its own path. The command exits with 1 if there is an error.

## Template scopes and roles

The template scopes are the scopes which the admin composition records, as the
workspace `scopes` method returns them. The role report composes the
workspace again for anonymous users and for each user, and lists the locales
and layers each gets.[^compose] For a locale or layer which anonymous users
also get, it lists the keys the roles add (`+`), remove (`-`) or change
(`~`); `(not anonymous)` marks one only the roles get. The report is sorted,
so a diff between two runs shows a change of access.

Without `--roles`, the users are each scope, and each role the scopes name,
eg. `uk.leeds`, `uk` and `leeds`. A nested scope is only granted by the joined
role `uk.leeds`,[^scopes] while a `roles` object is gated by the plain role.
`--roles europe,analyst+europe` reports a user with the role `europe` and one
with both roles instead. The report then lists the locales and layers which none of these users get
(`unreached` in the JSON), eg. a layer with `roles: { editor: true }` in a
locale with `role: scotland`, which needs `--roles scotland+editor`. Keys which
only a combination of roles adds to a layer others get are not listed.

The fixture shows the rule of [roles](../workspace/roles.md) which the report
makes visible: a layer with a role object, eg.
`roles: { europe: { filter: … } }`, is gated by that role, and anonymous users
do not get it. Add `"*": true` to keep it open.

## Not covered

- Remote sources, and the SQL of query templates. Composition queries no
  database.
- Plugin keys, which are `undocumented` until plugin bundles merge into the
  schema ([#3199](https://github.com/GEOLYTIX/xyz/issues/3199)).
- Rules on roles, eg. a role which removes `filter.default`; the report lists
  the change, and a person reviews it.
- Users with an `authorization_provider`.

# Examples

The fixture has a client and a templates folder, mapped by `deployment.env`.
The output is shortened:

```bash
pnpm workspace:check utils/knowledge/fixtures/deployment/client/workspace.json \
  --env utils/knowledge/fixtures/deployment/deployment.env --roles europe
```

```text
4 errors
  locales.admin.layers.countries.declutter: not allowed; no concept documents it [undocumented]
  …
4 warnings
  locales.uk.layers.retail_points.style.default.icon.svg: deprecated; use style.icon.url [deprecated] (knowledge/workspace/layer/style/icons.md)
  …
Template scopes: *, admin, analyst, editor, europe, scotland, scotland.glasgow, …
Roles (keys changed against anonymous):
  …
  europe
    uk
      countries (not anonymous)
      retail_points
    …
Not reached by these users; add a user with --roles, eg. a+b:
  locales.admin
  …
```

[^envreplace]: utils/envReplace.js
[^file]: provider/file.js
[^compose]: workspace/composeObj.js rolesTemplates
[^template]: workspace/getTemplate.js moduleTemplate
[^scopes]: workspace/scopes.js checkScope
