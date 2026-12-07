---
type: Workspace Key
title: Location editing
description: entry.edit makes infoj entries editable, with options, ranges and geometry drawing; dependents refresh other values after saving; use to let users change locations.
resource: ../../../apps/mapp/lib/location/decorate.mjs
tags: [workspace, location, infoj, edit, ui, security]
status: draft
x-xyz-keys:
  - { key: entry.edit, type: [boolean, object] }
  - { key: entry.edit.options, type: array }
  - { key: entry.edit.radio, type: boolean, requires: [entry.edit.options] }
  - { key: entry.edit.dynamic, type: boolean }
  - { key: entry.edit.query, type: string, default: distinct_values }
  - { key: entry.edit.placeholder, type: string }
  - { key: entry.edit.maxlength, type: integer }
  - { key: entry.edit.arraySeparator, type: string }
  - { key: entry.edit.min, type: number, default: -2147483648 }
  - { key: entry.edit.max, type: number, default: 2147483647 }
  - { key: entry.edit.step, type: number }
  - { key: entry.edit.range, type: boolean }
  - { key: entry.edit.draw, type: object }
  - { key: entry.edit.modify_btn, type: boolean }
  - { key: entry.edit.modify_label, type: string }
  - { key: entry.edit.delete, type: boolean }
  - { key: entry.edit.delete_label, type: string }
  - { key: entry.edit.snap, type: [object, boolean] }
  - { key: entry.hideHelp, type: boolean, description: Hides the help dialog of the geometry modify interaction. }
  - { key: entry.dependents, type: array }
  - { key: entry.dependents_layers, type: array }
  - { key: layer.deleteLocation, type: boolean }
  - { key: layer.toggleLocationViewEdits, type: boolean }
  - { key: layer.csv_upload, type: object, open: true, description: "Insert config of a csv upload, eg. a plugin; permits sql_table_insert for its table and fields." }
sources:
  - id: wiki
    resource: https://github.com/GEOLYTIX/xyz/wiki/Workspace-Configuration/3fc379b7ada42dff57f19e9f28694868e5a17cac
    x-xyz-revision: 3fc379b7ada42dff57f19e9f28694868e5a17cac
  - id: decorate
    resource: ../../../apps/mapp/lib/location/decorate.mjs
  - id: text
    resource: ../../../apps/ui/lib/locations/entries/text.mjs
  - id: numeric
    resource: ../../../apps/ui/lib/locations/entries/numeric.mjs
  - id: view
    resource: ../../../apps/ui/lib/locations/view.mjs
  - resource: ../../../apps/ui/lib/locations/entries/geometry.mjs
  - resource: ../../../apps/xyz/mod/workspace/templates/location_update.js
  - resource: ../../../apps/xyz/mod/workspace/templates/_locationAccess.js
  - resource: ../../../apps/mapp/tests/location/decorate.test.mjs
  - resource: ../../../apps/ui/tests/locations/entries/text.test.mjs
  - resource: ../../../apps/ui/tests/locations/view.test.mjs
  - resource: ../../../apps/ui/lib/locations/infoj.mjs
  - resource: ../../../apps/ui/lib/locations/entries/query_button.mjs
  - resource: ../../../apps/ui/lib/locations/entries/cloudinary.mjs
  - resource: ../../../apps/mapp/lib/mapview/interactions/modify.mjs
  - resource: ../../../apps/mapp/lib/mapview/interactions/snap.mjs
  - resource: ../../../apps/mapp/tests/mapview/interactions/modify.test.mjs
  - resource: ../../../apps/mapp/tests/mapview/interactions/snap.test.mjs
---
# Location editing

An entry with `edit` shows an input instead of its value; `edit: true` is the
same as `edit: {}`. Changed values are saved together: the location sends
them to the `location_update` query, then shows them as saved.[^decorate]
Updates of one location run one after another, in order.

Restrict layers with editable entries to the users who edit them with layer
[roles](../roles.md).

## Inputs

- Text: `placeholder`, `maxlength`. `options` turns the input into a
  dropdown, or radio buttons with `radio`. An empty `options` array, or
  `dynamic: true`, loads the options with `edit.query`, `distinct_values` of
  the field by default.[^text] `arraySeparator` splits text into an array.
- Numbers: `min` and `max` bound the value, `step` sets the increment, 1
  for integer and 0.1 for numeric entries by default, and `range` adds a
  slider. The slider shows only for a value within `min` and `max`,
  inclusive. A slider can't represent a null value, so an entry without a
  value shows the number input; a typed value shows the slider the next
  time the entry renders. Configure a `default` within `min` and `max` for
  a field which should always show the slider; the slider starts at the
  default.[^numeric]
- Geometry entries: `draw` enables drawing a new geometry, `modify_btn`
  editing the existing one, `delete` removing it, and `snap` snapping to
  other features; `modify_label` and `delete_label` label the buttons. `entry.hideHelp`
  hides the help dialog shown while modifying.
- `entry.default` fills a new location's value; see [location infoj](infoj.md).

## After saving

- `dependents` lists fields of the location which are reloaded after this
  entry is saved, eg. values computed by a trigger.
- `dependents_layers` lists layer keys which are reloaded.
- `layer.deleteLocation` adds a delete button to the location view.
- `layer.csv_upload`, like the `csvupload` and `sqlinsert` dataview
  toolbars, permits the `sql_table_insert` query for its `queryparams.table`
  and the columns of its `fields`; see
  [access control](../../environment/access-control.md).
- `layer.toggleLocationViewEdits` starts the view read-only, with a button to
  switch editing on.[^view]
- Saving restores the highlight interaction. An interaction started while the
  update is pending, eg. a plugin's map click interaction after a modified
  geometry is saved, is kept.[^decorate] A finished highlight, modify, draw
  or zoom interaction only removes its own listeners and layers, and is
  deleted from the mapview unless its callback started another interaction.
  A new interaction also finishes an interaction which the callback of the
  finished interaction started.

## While saving

The location view is locked while a save is pending: it is dimmed and
inert, so an input which has focus can't be edited either.[^decorate] A
render of the view keeps the lock. Query buttons, cloudinary uploads and
blocking geometry entries awaiting `api()` lock the view the same way.

A value set while the save is pending, eg. by a plugin, isn't saved with it.
The view keeps the value, shows the save button and leaves editing switched
on.[^view]

Plugins hold the lock with `location.lock(id)` and call the returned
`release` function in a `finally` block. The view stays locked until every
holder has released its lock. `location.locks` lists the held locks with the
`id` of each holder, eg. `location_update`, `query_button` or
`geometry_api`; locks with the same `id` are separate locks.

## Pitfalls

- `layer.edit.delete` and `layer.draw.delete` are legacy forms of
  `deleteLocation`.
- The `disabled` class of `location.view` isn't a lock: a render removes
  it, and it doesn't block the keyboard. Removed while a lock is held, the
  view looks enabled but stays inert. Use `location.lock()`.

# Examples

Retailer chosen from the values in the table, and a bounded size field. The
example layer is read in tests; editing writes to the devdb only in a running
view.

```json
{
  "dbs": "DEVDB",
  "locale": {
    "layers": {
      "retail_points": {
        "display": true,
        "format": "wkt",
        "table": "geodata.uk_glx_open_retail_points",
        "geom": "geom_p_4326",
        "srid": "4326",
        "qID": "id",
        "toggleLocationViewEdits": true,
        "infoj": [
          { "title": "Retailer", "field": "retailer", "edit": { "options": [] } },
          { "title": "Name", "field": "store_name", "edit": { "maxlength": 80 } },
          { "title": "Size band", "field": "size_band", "edit": { "options": [], "radio": true }, "dependents": ["pqi"] },
          { "title": "PQI", "field": "pqi" }
        ]
      }
    }
  }
}
```

[^decorate]: mapp location/decorate.mjs update, lock and syncFields
[^text]: ui entries/text.mjs textoptions
[^numeric]: ui entries/numeric.mjs edit
[^view]: ui locations/view.mjs
