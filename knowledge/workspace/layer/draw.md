---
type: Workspace Key
title: Layer drawing
description: layer.draw adds buttons which draw a geometry and create a new location in the layer table; use to let users add locations.
resource: ../../../apps/ui/lib/layers/panels/draw.mjs
tags: [workspace, layer, draw, location, ui]
status: draft
x-xyz-keys:
  - { key: layer.draw, type: object }
  - { key: layer.draw.point, type: [boolean, object] }
  - { key: layer.draw.line, type: [boolean, object] }
  - { key: layer.draw.polygon, type: [boolean, object] }
  - { key: layer.draw.rectangle, type: [boolean, object] }
  - { key: layer.draw.circle_2pt, type: [boolean, object] }
  - { key: layer.draw.circle, type: [boolean, object] }
  - { key: layer.draw.locator, type: [boolean, object] }
  - { key: layer.draw.hidden, type: boolean }
  - { key: layer.draw.drawer, type: boolean }
  - { key: layer.draw.popout, type: boolean }
  - { key: layer.draw.dialog, type: [boolean, object] }
  - { key: layer.draw.classList, type: string }
  - { key: layer.draw.hideHelp, type: boolean, description: Hides the help dialog of every drawing interaction. }
  - { key: layer.draw.defaults, type: object, description: Column values stored in every new record; they override the defaults of the drawing key. }
  - { key: layer.draw.point.defaults, type: object }
  - { key: layer.draw.point.default_fields, type: object }
  - { key: layer.draw.line.defaults, type: object }
  - { key: layer.draw.line.default_fields, type: object }
  - { key: layer.draw.polygon.defaults, type: object }
  - { key: layer.draw.polygon.default_fields, type: object }
  - { key: layer.draw.rectangle.defaults, type: object }
  - { key: layer.draw.rectangle.default_fields, type: object }
  - { key: layer.draw.circle_2pt.defaults, type: object }
  - { key: layer.draw.circle_2pt.default_fields, type: object }
  - { key: layer.draw.circle.defaults, type: object }
  - { key: layer.draw.circle.default_fields, type: object }
  - { key: layer.draw.locator.defaults, type: object }
  - { key: layer.draw.locator.default_fields, type: object }
  - { key: layer.draw.point.label, type: string }
  - { key: layer.draw.line.label, type: string }
  - { key: layer.draw.polygon.label, type: string }
  - { key: layer.draw.rectangle.label, type: string }
  - { key: layer.draw.circle_2pt.label, type: string }
  - { key: layer.draw.circle.label, type: string }
  - { key: layer.draw.locator.label, type: string }
  - { key: layer.draw.point.hideHelp, type: boolean }
  - { key: layer.draw.line.hideHelp, type: boolean }
  - { key: layer.draw.polygon.hideHelp, type: boolean }
  - { key: layer.draw.rectangle.hideHelp, type: boolean }
  - { key: layer.draw.circle_2pt.hideHelp, type: boolean }
  - { key: layer.draw.circle.hideHelp, type: boolean }
  - { key: layer.draw.locator.hideHelp, type: boolean }
  - { key: layer.draw.circle.radius, type: number, description: 'Initial radius or area, in units; defaults to the min of the unit and is limited to its max.' }
  - { key: layer.draw.circle.units, type: string, default: meter, examples: [meter, km, miles, meter2, km2], description: The initial unit; one which is not available becomes the first which is. }
  - { key: layer.draw.circle.unitsOptions, type: array, description: The units to offer; defaults to those of unitsConfig. }
  - { key: layer.draw.circle.unitsConfig, type: object, nullable: false, description: 'Replaces the config of all units; only list the five known units, others have no conversion. The circle drawing fails on null.' }
  - { key: layer.draw.circle.unitsConfig.*, type: object }
  - { key: layer.draw.circle.unitsConfig.*.title, type: string }
  - { key: layer.draw.circle.unitsConfig.*.min, type: number }
  - { key: layer.draw.circle.unitsConfig.*.max, type: number }
  - { key: entry.draw, type: object }
sources:
  - id: wiki
    resource: https://github.com/GEOLYTIX/xyz/wiki/Workspace-Configuration/3fc379b7ada42dff57f19e9f28694868e5a17cac
    x-xyz-revision: 3fc379b7ada42dff57f19e9f28694868e5a17cac
  - id: panel
    resource: ../../../apps/ui/lib/layers/panels/draw.mjs
  - id: drawing
    resource: ../../../apps/ui/lib/elements/drawing.mjs
  - id: create
    resource: ../../../apps/mapp/lib/location/create.mjs
  - resource: ../../../apps/ui/lib/locations/entries/geometry.mjs
  - resource: ../../../apps/xyz/mod/workspace/templates/location_new.js
  - resource: ../../../apps/xyz/mod/workspace/templates/_locationAccess.js
  - resource: ../../../apps/mapp/lib/mapview/interactions/draw.mjs
  - resource: ../../../apps/mapp/tests/mapview/interactions/draw.test.mjs
---
# Layer drawing

`layer.draw` adds a "new location" drawer to the layer view with a button for
each drawing key.[^panel] Drawing a geometry creates a new record in the layer
table through the `location_new` query, stores the geometry in `layer.geom`,
and opens the new location.[^create]

| Key | Draws |
| --- | --- |
| `point`, `line`, `polygon` | A point, a line or a polygon |
| `rectangle` | A rectangle from two corners |
| `circle_2pt` | A circle from its centre and a point on its edge |
| `circle` | A circle with a `radius` entered in the drawer, in `units`; `meter2` and `km2` enter its area |
| `locator` | A point at the user's current position |

A key set to `true` uses the defaults; an object configures the drawing
interaction; its `label` is the button text. A plugin adds keys to the
`mapp.ui.elements.drawing` registry; keys without a method are ignored; see
[extension points](../../plugins/extension-points.md).[^drawing]

- `hideHelp` hides the help dialog shown while drawing; set it on a
  drawing key's object to hide it for that interaction only.
- `hidden` creates no drawer; `drawer: false` shows the buttons without a
  drawer; `dialog` shows them in a dialog; `popout` and `classList` change
  the drawer.
- `defaults` of a drawing key, or of `layer.draw` for every key, maps
  columns to the values stored in the new record. `default_fields` of a
  drawing key maps columns to keys of the interaction, eg. the `radius` of a
  `circle`.[^create] The `location_new` query only accepts these columns
  besides `geom` and editable fields, and a `defaults` column only with its
  configured value; see [access control](../../environment/access-control.md).
- A geometry infoj entry has its own `draw` configuration for the geometry it
  edits; see [location geometry editing](../location/geometry-editing.md).
- New records get the default values of infoj entries with `default`; see
  [location infoj](../location/infoj.md).

## Pitfalls

- A layer without `geom` gets no drawer, with a console warning, and a new
  location is written to the `geom` column, so `draw` requires `geom`.[^create]
- `layer.draw.delete` is a legacy form of `layer.deleteLocation`.
- Restrict layers with drawing to the users who add locations with layer
  [roles](../roles.md).

# Examples

Point and current-position drawing on the retail points.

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
        "draw": { "point": true, "locator": true }
      }
    }
  }
}
```

[^panel]: ui layers/panels/draw.mjs
[^drawing]: ui elements/drawing.mjs
[^create]: mapp location/create.mjs
