---
type: Workspace Key
title: Location geometry editing
description: entry.edit on a geometry entry draws, modifies, snaps and deletes the location geometry; edits are map interactions which a new interaction cancels after a confirm; use to let users change location geometries.
resource: ../../../apps/ui/lib/locations/entries/geometry.mjs
tags: [workspace, location, infoj, edit, geometry, ui]
status: draft
x-xyz-keys:
  - { key: entry.edit.draw, type: object }
  - { key: entry.edit.modify_btn, type: boolean, description: Replaced by the modify button element; the button is shown for every editable entry with a value. }
  - { key: entry.edit.modify_label, type: string }
  - { key: entry.edit.delete, type: boolean }
  - { key: entry.edit.delete_label, type: string }
  - { key: entry.edit.snap, type: [object, boolean, string] }
  - { key: entry.hideHelp, type: boolean, description: Hides the help dialog of the geometry modify interaction. }
sources:
  - id: wiki
    resource: https://github.com/GEOLYTIX/xyz/wiki/Workspace-Configuration/3fc379b7ada42dff57f19e9f28694868e5a17cac
    x-xyz-revision: 3fc379b7ada42dff57f19e9f28694868e5a17cac
  - id: geometry
    resource: ../../../apps/ui/lib/locations/entries/geometry.mjs
  - id: drawing
    resource: ../../../apps/ui/lib/elements/drawing.mjs
  - id: finish
    resource: ../../../apps/mapp/lib/mapview/interactions/finish.mjs
  - id: decorate
    resource: ../../../apps/mapp/lib/location/decorate.mjs
  - id: verticeGeoms
    resource: ../../../apps/mapp/lib/utils/verticeGeoms.mjs
  - resource: ../../../apps/mapp/lib/mapview/interactions/modify.mjs
  - resource: ../../../apps/mapp/lib/mapview/interactions/draw.mjs
  - resource: ../../../apps/mapp/lib/mapview/interactions/snap.mjs
  - resource: ../../../apps/ui/tests/locations/entries/geometry.test.mjs
  - resource: ../../../apps/ui/tests/elements/drawing.test.mjs
  - resource: ../../../apps/mapp/tests/mapview/interactions/finish.test.mjs
  - resource: ../../../apps/mapp/tests/mapview/interactions/modify.test.mjs
  - resource: ../../../apps/mapp/tests/mapview/interactions/snap.test.mjs
  - resource: ../../../apps/mapp/tests/location/decorate.test.mjs
---
# Location geometry editing

A `geometry` entry with `edit` and a value shows a button to modify the
geometry on the map. Drawing replaces the geometry, and `delete` removes
it. A saved geometry is sent with the other changed values of the location;
see [location editing](editing.md) for saving and the location view lock.

## Configuration

- The modify button is added for every entry with `edit` and a value;
  `modify_label` labels it. The entry assigns the button element to
  `edit.modify_btn`, so a configured value is replaced. `entry.hideHelp`
  hides the help dialog shown while modifying.[^geometry]
- `edit.draw` takes drawing keys like [layer drawing](../layer/draw.md),
  eg. `polygon` or `isoline_here` from a plugin. A drawn geometry replaces the
  entry value instead of creating a new location.
- `edit.delete` adds a button which sets the geometry to null; `delete_label`
  labels it.
- `edit.snap` snaps the vertices to the features of a layer while modifying:
  `true` snaps to the location layer, a layer key or `{ "layer": key }` to
  another layer in the mapview.

## Map interactions

The mapview has one current interaction. Starting a new interaction, eg.
measuring or drawing on another layer, cancels the current one; the user
doesn't have to cancel it first. A finished highlight, modify, draw or zoom
interaction only removes its own listeners and layers, and is deleted from
the mapview unless its callback started another interaction. A new
interaction also finishes an interaction which the callback of the finished
interaction started.[^finish]

A modify or draw interaction started from a geometry entry belongs to its
location (`interaction.location`).[^geometry][^drawing]

- Once the geometry has been modified or a vertex drawn, the user confirms
  before a new interaction discards the changes. Cancelling the dialog keeps
  the edit; confirming starts the new interaction.[^finish] An edit without
  changes is cancelled without a confirm.
- Toggling off the entry's own modify or draw button cancels without a
  confirm.
- Closing the location finishes its own interaction and keeps any other.
  Saving the location doesn't finish the current interaction, eg. a modify of
  this location started while an isoline was requested, the modify of another
  location, or a plugin's route measurement.[^decorate]
- A render of the location view during a modify doesn't show the entry
  geometry under the modified copy. The modify button stays active, also
  when the entry elements are recreated, so a click cancels the
  modify.[^geometry]

A plugin which calls `mapview.interactions.finish(retry)` gets `false`
while the dialog is shown, and `retry` is called once the user confirms; see
[plugin interactions](../../plugins/interactions.md).

## Pitfalls

- A `GeometryCollection` value can't be modified: the vertex style throws on
  every render frame (#3203).[^verticeGeoms] Store single geometry types,
  eg. with a typed geometry column.
- The confirm only covers geometry entries. A location drawn from the
  [layer drawing](../layer/draw.md) panel isn't a location yet, so a new
  interaction cancels it without a confirm.

# Examples

A polygon which can be modified with snapping, redrawn as a rectangle or
polygon, and deleted. Editing writes to the devdb only in a running view.

```json
{
  "dbs": "DEVDB",
  "locale": {
    "layers": {
      "scratch_polygon": {
        "display": true,
        "format": "wkt",
        "table": "example.scratch_polygon",
        "geom": "geom_3857",
        "srid": "3857",
        "qID": "id",
        "infoj": [
          { "title": "Name", "field": "name", "edit": true },
          {
            "type": "geometry",
            "field": "geom_3857",
            "fieldfx": "ST_AsGeoJSON(geom_3857)",
            "display": true,
            "edit": {
              "snap": true,
              "delete": true,
              "draw": { "polygon": true, "rectangle": true }
            }
          }
        ]
      }
    }
  }
}
```

[^geometry]: ui entries/geometry.mjs modify, cancelInteraction and edit
[^drawing]: ui elements/drawing.mjs drawOnclick and cancelDraw
[^finish]: mapp mapview/interactions/finish.mjs finishCurrent and confirmFinish
[^decorate]: mapp location/decorate.mjs remove and updateLocation
[^verticeGeoms]: mapp utils/verticeGeoms.mjs
