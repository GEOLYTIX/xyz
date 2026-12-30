---
type: Workspace Key
title: Dataview renderers
description: The dataview key which names the renderer of a dataview, the table and chart options of the plugin renderers, and how to migrate a dataview which relies on the legacy guess; use when the check reports a missing dataview.
resource: ../../apps/ui/lib/Dataview.mjs
tags: [workspace, dataview, table, chart, ui, migration]
status: draft
x-xyz-keys:
  - { key: dataview.dataview, type: string, required: true, pattern: '\S', examples: [Json, tabulator, chartjs], description: The renderer in mapp.ui.utils. Plugins add values to it; see plugins/extension-points.md. }
  - { key: entry.dataview, type: string, pattern: '\S', required: { when: { entry.type: dataview } }, description: The renderer of a dataview entry; an empty name is the legacy guess. }
  - { key: dataview.props, type: object }
  - { key: dataview.table, type: object, open: true, description: Options of the tabulator renderer; the Tabulator plugin documents them. }
  - { key: dataview.chart, type: object, open: true, description: Options of the chartjs renderer; the chartjs plugin documents them. }
sources:
  - id: dataview
    resource: ../../apps/ui/lib/Dataview.mjs
  - resource: ../../apps/ui/lib/utils/jsonDataview.mjs
  - id: skip
    resource: ../../apps/ui/lib/locations/infoj.mjs
  - resource: ../../apps/ui/tests/Dataview.test.mjs
  - resource: ../../apps/ui/tests/utils/jsonDataview.test.mjs
---
# Dataview renderers

`dataview` names the renderer of a [dataview](dataviews.md) in
`mapp.ui.utils`. The core has `Json`, a JSON viewer whose editor options are
`props`. Plugins, which the locale must load, add `tabulator`, configured by
the `table` object, and `chartjs`, configured by `chart`. The documentation of
each plugin covers these options.

Always set `dataview`. The strict schema requires it on each dataview in
`layer.dataviews` and on an entry with `type: dataview`.

## Legacy guess

Without `dataview`, the decorator guesses the renderer, in this
order:[^dataview]

1. A `chart` selects `chartjs`.
2. A `columns` array is moved to `table.columns` with a console warning, and
   selects `tabulator`.
3. A `table` selects `tabulator`, also over a `chart` before it.
4. With none of them, the dataview fails with the error
   `mapp.ui.utils.undefined doesnt exist`.

## Migrating a missing dataview

When `pnpm workspace:check` reports `missing dataview`, set the value the guess
selects, so the dataview renders as before:

| The dataview has | Change |
| --- | --- |
| `chart`, and no `table` or `columns` | Add `"dataview": "chartjs"` |
| A `table` object | Add `"dataview": "tabulator"`, also when it has a `chart` |
| `columns` | Move it to `table.columns` and add `"dataview": "tabulator"` |
| None of them, and the entry is not skipped | Already broken; set the renderer intended, or remove it |

Set `dataview` where the dataview is defined, in the layer template or
workspace file which the composed path comes from, rather than on each layer
which uses the template.

## Pitfalls

- A `table` string, eg. a table name meant for the query, selects `tabulator`
  with the string as its options. Move it to `queryparams.table` and set the
  renderer intended; the strict schema reports it as a type error.
- A table or chart without its plugin fails to render. Check that the locale
  loads the plugin.
- An entry with `skipEntry` is never created, so no renderer is guessed and
  nothing fails.[^skip] An entry which only carries a query template does
  not need to be a dataview: remove `type` and keep the `query` which names
  the template, since composition registers an inline query template only
  when its object names its key; see [templates](templates.md). Set the
  renderer when a role merges `skipEntry`, since other roles create the entry.

# Examples

A location dataview, which shows the location's fields as JSON.

```json
{
  "dbs": "DEVDB",
  "locale": {
    "layers": {
      "countries": {
        "format": "geojson",
        "table": "naturalearth.countries",
        "geom": "geom_4326",
        "srid": "4326",
        "qID": "id",
        "infoj": [
          { "field": "name", "title": "Name" },
          { "type": "dataview", "dataview": "Json", "label": "Fields", "data": { "continent": "Europe" } }
        ]
      }
    }
  }
}
```

[^dataview]: ui Dataview.mjs checkDataview
[^skip]: ui locations/infoj.mjs entrySkip
