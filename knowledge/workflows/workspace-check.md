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
  - id: auth
    resource: ../../apps/xyz/mod/user/auth.js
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

Findings are grouped by `key`, in which the name of a map entry is `*`, eg.
`layer.style.themes.*.type`, since a template repeats a key in many locales. A
group has a `severity`, `rule`, `key`, `message`, the `concept` which owns the
key, if any, the `count` of places, and up to five `paths` as examples:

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
every role. The command exits with 1 if there is an error.

## Template scopes and roles

The template scopes are the scopes which the admin composition records, as the
workspace `scopes` method returns them. The role report composes the workspace
again for a logged in user without roles, and for each role.[^compose] Each
user has the roles of a login: `*`, and the leading parts of a dotted
role.[^auth] Anonymous access is not reported. The text lists what the user
without roles gets, and for each role only what differs: keys the role adds
(`+`), removes (`-`) or changes (`~`), and the locales and layers marked
`(role only)`. The JSON lists every locale and layer of each role. Both are
sorted, so a diff between two runs shows a change of access.

Without `--roles`, the users are each scope, and each role the scopes name,
eg. `uk.leeds`, `uk` and `leeds`. A nested scope is only granted by the joined
role `uk.leeds`.[^scopes] `--roles europe,analyst+europe` reports a user with
the role `europe` and one with both roles instead. The report then lists the
locales and layers none of these users get (`unreached` in the JSON), eg. a layer
with `roles: { editor: true }` in a locale with `role: scotland`, which needs
`--roles scotland+editor`. Keys which only a combination of roles adds to a layer
others get are not listed.

As [roles](../workspace/roles.md) explains, a layer with a role object, eg.
`roles: { europe: { filter: … } }`, is `(role only)` unless it has `"*": true`.

## Not covered

- Remote sources, and the SQL of query templates. Composition queries no
  database.
- Plugin keys, which are `undocumented` until plugin bundles merge into the
  schema ([#3199](https://github.com/GEOLYTIX/xyz/issues/3199)).
- Rules on roles, eg. a role which removes `filter.default`; the report lists
  the change, and a person reviews it.
- Users with an `authorization_provider`.

# Examples

Shortened output for the fixture, whose folders `deployment.env` maps:

```bash
pnpm workspace:check utils/knowledge/fixtures/deployment/client/workspace.json \
  --env utils/knowledge/fixtures/deployment/deployment.env --roles europe
```

```text
3 errors in 4 places
  layer.declutter: not allowed; no concept documents it [undocumented]
      locales.admin.layers.countries.declutter
  …
Template scopes: *, admin, analyst, editor, europe, scotland, scotland.glasgow, …
What each role changes, compared with a user without roles:
  europe
    uk
      countries (role only)
    …
Not reached by these users; add a user with --roles, eg. a+b:
  locales.admin
  …
```

[^envreplace]: utils/envReplace.js
[^file]: provider/file.js
[^compose]: workspace/composeObj.js rolesTemplates
[^template]: workspace/getTemplate.js moduleTemplate
[^auth]: user/auth.js auth
[^scopes]: workspace/scopes.js checkScope
