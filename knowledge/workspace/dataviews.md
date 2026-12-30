---
type: Workspace Key
title: Dataviews
description: Dataviews show query results as JSON, tables or charts for a layer or a location, refreshed with the map or filter; use to add tables and charts.
resource: ../../apps/ui/lib/Dataview.mjs
tags: [workspace, dataview, table, chart, ui]
status: draft
x-xyz-keys:
  - { key: layer.dataviews, type: object, nullable: false, description: 'The dataviews panel; omit it to have none, as the panel fails on null.' }
  - { key: layer.dataviews.*, type: [object, boolean], ref: dataview, nullable: false, description: 'A dataview; a boolean is skipped, eg. false to drop one from a template. The panel fails on null.' }
  - { key: layer.dataviews.drawer, type: boolean, nullable: false }
  - { key: layer.dataviews.popout, type: boolean, nullable: false }
  - { key: layer.dataviews.classList, type: string, nullable: false }
  - { key: layer.dataviews.dialog, type: [boolean, object], open: true, nullable: false, description: 'true, or the options of the dataviews dialog; an object is also taken for a dataview, which logs a missing renderer error.' }
  - { key: layer.dataviews.hide, type: boolean, nullable: false, description: 'Create the dataviews without the panel which lists them.' }
  - { key: dataview.title, type: string }
  - { key: dataview.label, type: string }
  - { key: dataview.target, type: string }
  - { key: dataview.display, type: boolean }
  - { key: dataview.query, type: string }
  - { key: dataview.queryparams, type: object }
  - { key: dataview.queryparams.*, type: [string, number, boolean, object, array] }
  - { key: dataview.queryparams.table, type: [boolean, string] }
  - { key: dataview.queryparams.filter, type: [boolean, object] }
  - { key: dataview.queryparams.viewport, type: [boolean, string] }
  - { key: dataview.queryparams.z, type: [boolean, number] }
  - { key: dataview.queryparams.id, type: [boolean, string, integer] }
  - { key: dataview.queryparams.qID, type: [boolean, string] }
  - { key: dataview.queryparams.center, type: [boolean, string] }
  - { key: dataview.queryparams.geom, type: [boolean, string] }
  - { key: dataview.viewport, type: boolean }
  - { key: dataview.mapChange, type: boolean }
  - { key: dataview.dynamic, type: boolean }
  - { key: dataview.reload, type: boolean }
  - { key: dataview.data, type: [object, array] }
  - { key: dataview.toolbar, type: object }
sources:
  - id: wiki
    resource: https://github.com/GEOLYTIX/xyz/wiki/Workspace-Configuration/3fc379b7ada42dff57f19e9f28694868e5a17cac
    x-xyz-revision: 3fc379b7ada42dff57f19e9f28694868e5a17cac
  - id: dataview
    resource: ../../apps/ui/lib/Dataview.mjs
  - id: params
    resource: ../../apps/mapp/lib/utils/queryParams.mjs
  - id: panel
    resource: ../../apps/ui/lib/layers/panels/dataviews.mjs
  - id: entry
    resource: ../../apps/ui/lib/locations/entries/dataview.mjs
  - resource: ../../apps/ui/lib/utils/dataview.mjs
  - resource: ../../apps/ui/tests/Dataview.test.mjs
  - resource: ../../apps/ui/tests/layers/panels/dataviews.test.mjs
  - resource: ../../apps/ui/tests/locations/entries/dataview.test.mjs
  - resource: ../../apps/ui/tests/utils/dataview.test.mjs
---
# Dataviews

A dataview runs a query template and renders the response. Dataviews are
configured in two places:

- `layer.dataviews` maps keys to dataviews; the layer view lists them with
  checkboxes in a drawer. `drawer: false` lists them without one, `dialog`
  in a dialog, and `popout` and `classList` change the drawer.[^panel]
- An infoj entry with `type: dataview` is a dataview for the location; its
  `target` defaults to the location view.[^entry]

## Renderer and target

`dataview` names the renderer, eg. the core `Json` or the `tabulator` and
`chartjs` plugins; [dataview renderers](dataview-renderers.md) covers it,
the `table` and `chart` options, and the migration of a missing `dataview`.

`target` is the id of an element, or `tabview` for the tab bar of the default
view. `label` (defaulting to `title` or the key) adds the display checkbox;
`display` shows the dataview at once.

## Data

`data` is shown as is. Otherwise `query` names the query template, with
`queryparams`. The layer's `queryparams` are merged in, and some params
resolve when set to `true`:[^params]

| Param | Value |
| --- | --- |
| `table` | The layer table for the current zoom |
| `filter` | The layer's current filter |
| `viewport` | The map extent; also `dataview.viewport` |
| `z` | The zoom level |
| `id`, `qID` | The location ID and ID column, for location dataviews |
| `center`, `geom` | The map centre, and the layer geometry column |

`mapChange` reloads the dataview after the map moves, while it and its layer
are displayed. `reload` reloads it whenever it is shown; `dynamic` recreates
it. `toolbar` adds buttons above the dataview, eg. `update`, which edits the
query in a dialog; the plugins add `download_csv` and others.

## Pitfalls

- The query template must use `${table}`, `${filter}` and `${viewport}` for
  the matching params to apply.
- `false` drops a dataview which a template adds. `null` makes the panel
  throw, and the layer view is not built, so the strict schema rejects it;
  replace it with `false`.[^panel]

# Examples

Countries with two JSON dataviews: population statistics and a count of the
countries in the current filter.

```json
{
  "dbs": "DEVDB",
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
          "drawer": false,
          "population": { "title": "Population", "dataview": "Json", "query": "field_stats", "queryparams": { "table": true, "field": "pop_est" } },
          "count": { "title": "Countries", "dataview": "Json", "query": "location_count", "queryparams": { "table": true, "filter": true } }
        }
      }
    }
  }
}
```

[^panel]: ui layers/panels/dataviews.mjs
[^entry]: ui locations/entries/dataview.mjs
[^params]: mapp utils/queryParams.mjs
