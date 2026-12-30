---
type: Workspace Key
title: Query templates
description: Templates which hold SQL, the keys which restrict them, and value_only, reduce and nonblocking which shape the response; use to add a query for a dataview, infoj entry or plugin.
resource: ../../apps/xyz/mod/query.js
tags: [workspace, template, query, xyz, security]
status: draft
x-xyz-keys:
  - { key: workspace.templates.*.dbs, type: string }
  - { key: workspace.templates.*.admin, type: boolean }
  - { key: workspace.templates.*.layer, type: boolean }
  - { key: workspace.templates.*.statement_timeout, type: integer }
  - { key: workspace.templates.*.value_only, type: boolean, description: Respond with the first value of the first row. }
  - { key: workspace.templates.*.reduce, type: boolean, description: 'Respond with an array of values for each row, without column names.' }
  - { key: workspace.templates.*.nonblocking, type: boolean, description: 'Respond with 202 once the query is sent, without its result.' }
sources:
  - id: wiki
    resource: https://github.com/GEOLYTIX/xyz/wiki/Templates-%5BWorkspace%5D/3fc379b7ada42dff57f19e9f28694868e5a17cac
    x-xyz-revision: 3fc379b7ada42dff57f19e9f28694868e5a17cac
  - id: query
    resource: ../../apps/xyz/mod/query.js
  - id: dbs
    resource: ../../apps/xyz/mod/utils/dbs.js
  - resource: ../../apps/xyz/mod/workspace/templates/_queries.js
  - resource: ../../apps/xyz/tests/mod/query.test.mjs
---
# Query templates

A query template is a [template](templates.md) with SQL in `template`, or a
module which renders SQL. Requests name it with the `template` param and never
send SQL. The SQL uses `${name}` for checked identifiers, eg. `${table}`,
`${filter}`, `${viewport}`, and `%{name}` for values, which are sent as query
parameters.[^query]

`dbs` selects the connection; `admin` requires an admin user, and `layer` a
layer param; `statement_timeout` limits the query in milliseconds.

## Response

By default the response is an array of row objects, or the object itself for a
single row. A query without rows, or with only null values, responds with 202
and a text.[^query]

| Flag | Response |
| --- | --- |
| `value_only` | The first value of the first row, eg. a count |
| `reduce` | An array of rows, each an array of its values; wins over `value_only` |
| `nonblocking` | 202 and a text once the query is sent |

A request param of the same name sets a flag which the template does not set;
`false` in the template prevents that.

Use `nonblocking` for a query whose result nobody waits for, eg. to refresh a
materialized view. A query which fails later is only logged.[^dbs]

## Pitfalls

- `${...}` is written into the SQL. Use `%{...}` for any value a user can
  choose.
- `${table}` is checked as an identifier, which does not limit it to the
  tables of a layer. Only a request with a layer param checks the table
  against the layer and applies the layer's filter, so set `layer: true` on
  a template which reads `${table}`, and add `WHERE true ${filter}` before
  any `GROUP BY` so that the layer's default filter restricts its rows, as
  the core `location_count` template does.
- `value_only` drops all other columns and rows. A module or dataview which
  expects rows needs the query without it.

# Examples

A count as a single value, and rows without column names, in two dataviews
of a layer. Both templates require the layer, which limits `${table}` to its
tables, and apply its filter.

```json
{
  "dbs": "DEVDB",
  "templates": {
    "country_count": {
      "template": "SELECT count(*)::integer FROM ${table} WHERE true ${filter}",
      "layer": true,
      "value_only": true
    },
    "countries_by_continent": {
      "template": "SELECT continent, count(*)::integer FROM ${table} WHERE true ${filter} GROUP BY continent",
      "layer": true,
      "reduce": true
    }
  },
  "locale": {
    "layers": {
      "countries": {
        "display": true,
        "format": "geojson",
        "table": "naturalearth.countries",
        "geom": "geom_4326",
        "srid": "4326",
        "qID": "id",
        "dataviews": {
          "count": { "dataview": "Json", "query": "country_count", "queryparams": { "table": true, "filter": true } },
          "continents": { "dataview": "Json", "query": "countries_by_continent", "queryparams": { "table": true, "filter": true } }
        }
      }
    }
  }
}
```

[^query]: query.js getQueryFromTemplate and sendRows
[^dbs]: utils/dbs.js
