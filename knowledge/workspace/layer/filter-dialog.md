---
type: Workspace Key
title: Filter dialog
description: layer.filter.dialog shows the filter panel as a button which opens a dialog, and replaces the legacy multi_filter plugin keys; use when a filter panel should open in a dialog or the check reports a deprecated multi_filter key.
resource: ../../../apps/ui/lib/elements/drawer.mjs
tags: [workspace, layer, filter, ui, migration]
status: draft
x-xyz-keys:
  - { key: layer.filter.dialog, type: [object, boolean], open: true, description: Dialog options; other options are passed to mapp.ui.elements.dialog. }
  - { key: layer.filter.dialog.btn_label, type: string, default: Filtering }
  - { key: layer.filter.dialog.btn_title, type: string, description: The title of the button; defaults to btn_label. }
  - { key: layer.filter.dialog.title, type: string, default: Filtering }
  - { key: layer.filter.dialog.icon, type: string, default: filter_alt, description: A Material Symbols name for the button. }
  - { key: layer.filter.dialog.showOnLayerDisplay, type: boolean, description: Shows the dialog again when the layer is displayed. }
  - { key: layer.multi_filter, type: [boolean, object], deprecated: layer.filter.dialog, description: Turns the filter panel into a dialog listing all entry fields. }
  - { key: layer.multi_filter.target, type: string, deprecated: true, description: Not read; the panel is always a dialog. }
  - { key: layer.multi_filter.viewport, type: boolean, deprecated: layer.filter.viewport, description: Not read. }
  - { key: layer.multi_filter.viewport_description, type: string, deprecated: layer.filter.viewport_description, description: Not read. }
  - { key: layer.multi_filter.showOnLayerDisplay, type: boolean, deprecated: layer.filter.dialog.showOnLayerDisplay, description: Not read. }
  - { key: layer.multi_filter.btn_label, type: string, deprecated: layer.filter.dialog.btn_label, description: Not read. }
  - { key: layer.multi_filter.btn_hover, type: string, deprecated: layer.filter.dialog.btn_title, description: Not read. }
  - { key: layer.multi_filter.title, type: string, deprecated: layer.filter.dialog.title, description: Not read. }
  - { key: layer.multi_filter.dropdown_placeholder, type: string, deprecated: true, description: Not read; the dropdown shows the filter_select dictionary text. }
  - { key: layer.multi_filter.layer_filter, type: boolean, deprecated: true, description: Not read. }
sources:
  - id: drawer
    resource: ../../../apps/ui/lib/elements/drawer.mjs
  - id: panel
    resource: ../../../apps/ui/lib/layers/panels/filter.mjs
  - resource: ../../../apps/ui/tests/elements/drawer.test.mjs
  - resource: ../../../apps/ui/tests/layers/panels/filter.test.mjs
---
# Filter dialog

With `layer.filter.dialog` the [filter panel](filter.md) is a button in the
layer view which opens the panel in a dialog, instead of a drawer. `true`
takes the defaults; an object sets the button and dialog options.[^panel] The
dialog shows the layer name, the location count with `viewport_description`,
the clear and reset buttons, the filter dropdown and the filter cards.

The dialog closes when the layer is hidden. With `showOnLayerDisplay` it is
shown again when the layer is displayed.[^drawer] Opening the dialog displays
the layer.

## Legacy multi_filter

The multi_filter plugin is part of the core since v4.17, and the plugin must
not be loaded. The core reads only whether `layer.multi_filter` is set: it
sets `filter.dialog` to `true`, sets `includeAll` unless `filter.include`
lists fields, and deletes `filter.hidden`.[^panel] The keys inside
`multi_filter` are not read, so their buttons, texts and the viewport count
fall back to the defaults.

Migrate a layer by removing `multi_filter` and setting the filter keys:

| multi_filter | filter |
| --- | --- |
| `true`, `{}` or `target` | `dialog: true` (or an object) and `includeAll: true` |
| `viewport` | `viewport` |
| `viewport_description` | `viewport_description` |
| `showOnLayerDisplay` | `dialog.showOnLayerDisplay` |
| `btn_label`, `btn_hover`, `title` | `dialog.btn_label`, `dialog.btn_title`, `dialog.title` |
| `dropdown_placeholder`, `layer_filter` | none |
| `filter.hidden: true` | remove `hidden`, or set `hidden: false` over a template |

Keep `includeAll` out when `filter.include` lists the fields.

The legacy plugin set `filter.hidden: true` to hide the drawer it replaced,
and the core deletes it only while `multi_filter` is set. Without
`multi_filter`, `filter.hidden` hides the panel, including its dialog, so
remove it from the layer. Set `hidden: false` when a template supplies
`hidden: true`.

## Pitfalls

- `multi_filter` replaces a `filter.dialog` object with `true`; set the
  dialog options only after removing `multi_filter`.
- Removing `multi_filter` but keeping `filter.hidden: true` hides the
  filter panel, even with `dialog` and `includeAll` set.
- `showOnLayerDisplay` shows a dialog which was opened before. Unlike the
  legacy plugin, it does not open the dialog on the first layer display.
- `multi_filter.viewport` is not read. Without `filter.viewport`, the count
  and histograms cover all locations, not only those in the viewport.

# Examples

A layer whose filter dialog lists all entry fields and counts the locations
in the viewport, migrated from `multi_filter`. `hidden: false` overrides the
`filter.hidden: true` which a legacy template sets with `multi_filter`.

```json
{
  "dbs": "DEVDB",
  "locale": {
    "layers": {
      "retail_points": {
        "format": "wkt",
        "table": "geodata.uk_glx_open_retail_points",
        "geom": "geom_p_4326",
        "srid": "4326",
        "qID": "id",
        "filter": {
          "hidden": false,
          "includeAll": true,
          "viewport": true,
          "viewport_description": "on the current map",
          "dialog": { "btn_label": "Open Filter Panel", "showOnLayerDisplay": true }
        },
        "infoj": [
          { "title": "Retailer", "field": "retailer" },
          { "title": "Fascia", "field": "fascia" }
        ]
      }
    }
  }
}
```

[^panel]: panels/filter.mjs filterPanel and multi_filter
[^drawer]: drawer.mjs drawerDialog and openDialog
