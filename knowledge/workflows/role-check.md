---
type: Guide
title: Role check
description: Test offline that a user with each role of a deployment workspace gets a workspace, and that the XYZ API's query handler accepts the queries of its layers, locations, dataviews and gazetteer.
tags: [roles, queries, workspace, validation, deployment]
status: draft
resource: ../../utils/knowledge/queries.mjs
sources:
  - resource: ../../utils/knowledge/queries.test.mjs
  - resource: ../../utils/knowledge/workspace.mjs
  - id: compose
    resource: ../../apps/xyz/mod/workspace/composeObj.js
  - id: query
    resource: ../../apps/xyz/mod/query.js
  - id: params
    resource: ../../apps/mapp/lib/utils/queryParams.mjs
  - id: options
    resource: ../../apps/ui/lib/locations/entries/text.mjs
  - id: filter
    resource: ../../apps/ui/lib/layers/panels/filter.mjs
  - resource: ../../apps/ui/lib/layers/filters.mjs
  - resource: ../../apps/mapp/lib/layer/featureFields.mjs
  - id: auth
    resource: ../../apps/xyz/mod/user/auth.js
  - id: scopes
    resource: ../../apps/xyz/mod/workspace/scopes.js
  - resource: https://github.com/GEOLYTIX/xyz/issues/3204
---
# Role check

[`pnpm workspace:check`](workspace-check.md) tests whether a role works: a user
with the role gets a workspace, and the XYZ API accepts the queries of what they
get.

## Queries

For each role, the check composes the locales and layers as a logged in user
with the role.[^compose] It then passes every query MAPP would request for them
to the XYZ API's query handler,[^query] as that user:

- the data and a location of each layer, and its hover;
- each object with a `query` key, eg. an infoj entry, a dataview or a plugin;
- the empty or dynamic `options` of an editable entry;[^options]
- the values or range which a filter in the filter panel does not
  configure;[^filter]
- the gazetteer, if the user gets its layer.

MAPP's own methods build the params,[^params] with sample values for those which
only the browser knows, eg. `id` or `viewport`. No database is queried. A query
is one of:

| Status | Meaning |
| --- | --- |
| passed | The handler accepts the query and builds its SQL. |
| failed | The handler returns an error: the role may not access the template or the layer, the template does not exist, the layer does not reference the `table`, or the `dbs` has no connection. |
| untested | The query needs params which the workspace does not set, eg. from a plugin, or a request body, or it writes to the database, or it is a module, a remote source or for another `host`. |

A failed query which MAPP would not send, eg. of a hidden entry, is reported
too. Failed and untested queries are grouped, with the roles they apply to.

## Users

Each user has the roles of a login: `*`, and the leading parts of a dotted
role.[^auth] Anonymous access is not tested. Without `--roles`, the users are one
without roles, each template scope, and each role the scopes name, eg.
`uk.leeds`, `uk` and `leeds`. A nested scope is only granted by the joined role
`uk.leeds`.[^scopes] `--roles europe,analyst+europe` tests a user with the role
`europe` and one with both roles instead. A role which gets no locale is only an
error if it is listed, since others may only be used together.

## Report

The report lists the locales and layers none of these users get, eg. a layer
with `roles: { editor: true }` in a locale with `role: scotland`, which needs
`--roles scotland+editor`. The JSON also lists the locales and layers of each
role, sorted, so a diff between two runs shows a change of access. See
[roles](../workspace/roles.md) for how they gate a layer.

## Not covered

- The themes, labels and hovers which a user switches to: the fields of the data
  query are those of the first shown.
- The queries of a numeric filter's `histogram` without a `query` key.
- Whether a query runs: its SQL is built but not sent to a database, so a
  missing table or column is not found.
- Whether a role should get a layer, or the keys it changes, eg. a role which
  removes `filter.default`.
- Users with an `authorization_provider`.

[^compose]: workspace/composeObj.js rolesTemplates
[^query]: mod/query.js query
[^params]: lib/utils/queryParams.mjs queryParams
[^options]: ui/locations/entries/text.mjs textoptions
[^filter]: ui/layers/panels/filter.mjs listFilter
[^auth]: user/auth.js auth
[^scopes]: workspace/scopes.js checkScope
