---
type: Workspace Key
title: Icon scaling
description: layer.style.icon_scaling scales point icons by a numeric field and adds scale controls to the style panel; use to size points by a value.
resource: ../../../../apps/mapp/lib/layer/featureStyle.mjs
tags: [workspace, layer, style, icon, mapp, ui]
status: draft
x-xyz-keys:
  - { key: layer.style.icon_scaling, type: object }
  - { key: layer.style.icon_scaling.field, type: string, description: Numeric feature property which scales the icon. }
  - { key: layer.style.icon_scaling.fields, type: object, description: Named fields offered in a style panel dropdown. }
  - { key: layer.style.icon_scaling.fields.*, type: object, open: true, description: 'Assigned to icon_scaling when selected; may also set scaleFactor, max or cluster.' }
  - { key: layer.style.icon_scaling.fields.*.field, type: string }
  - { key: layer.style.icon_scaling.fields.*.title, type: string }
  - { key: layer.style.icon_scaling.scaleFactor, type: number }
  - { key: layer.style.icon_scaling.max, type: number }
  - { key: layer.style.icon_scaling.cluster, type: [boolean, string] }
  - { key: layer.style.icon_scaling.hidden, type: boolean, description: Do not show icon scaling controls in the style panel. }
  - { key: layer.style.icon_scaling.icon, type: [boolean, object], description: Any truthy value adds the slider. }
  - { key: layer.style.icon_scaling.minScale, type: number, default: 0.1 }
  - { key: layer.style.icon_scaling.maxScale, type: number }
  - { key: layer.style.icon_scaling.clusterScale, type: [boolean, number], requires: [layer.style.cluster], description: Any truthy value adds the slider; its value is not used. }
  - { key: layer.style.icon_scaling.zoomInScale, type: boolean }
  - { key: layer.style.icon_scaling.zoomOutScale, type: boolean }
sources:
  - id: wiki
    resource: https://github.com/GEOLYTIX/xyz/wiki/Workspace-Configuration/3fc379b7ada42dff57f19e9f28694868e5a17cac
    x-xyz-revision: 3fc379b7ada42dff57f19e9f28694868e5a17cac
  - id: featurestyle
    resource: ../../../../apps/mapp/lib/layer/featureStyle.mjs
  - id: parser
    resource: ../../../../apps/mapp/lib/layer/styleParser.mjs
  - id: layerstyle
    resource: ../../../../apps/ui/lib/elements/layerStyle.mjs
  - resource: ../../../../apps/mapp/tests/layer/featureStyle.test.mjs
  - resource: ../../../../apps/ui/tests/elements/layerStyle.test.mjs
---
# Icon scaling

`layer.style.icon_scaling` scales icons by a numeric `field`: the scale is
`1 + value / scaleFactor` (or `max`), negative values do not scale. Cluster
icons are only scaled with `cluster`, summing values, or averaging them with
`"avg"`.[^featurestyle] `fields` offers named fields in a dropdown; the
selected entry is assigned to `icon_scaling`, and the first entry's `field` is
the default.[^parser]

The ui adds style panel controls unless `hidden`:[^layerstyle]

- `icon` adds a slider for `style.default.scale`, from `minScale` (0.1) to
  `maxScale` (three times the scale).
- `clusterScale` adds one for `style.cluster.clusterScale`, shown only when the
  cluster style sets it.
- `zoomInScale` and `zoomOutScale` add sliders for the layer.style keys,
  which have no effect ([#3154](https://github.com/GEOLYTIX/xyz/issues/3154)).

# Examples

Points scaled by a numeric column, with a slider for their base scale.

```json
{
  "dbs": "DEVDB",
  "locale": {
    "layers": {
      "locations": {
        "display": true,
        "format": "wkt",
        "table": "example.locations",
        "geom": "geom",
        "srid": "4326",
        "qID": "id",
        "params": { "default_fields": ["id"] },
        "style": {
          "default": { "icon": { "type": "dot", "fillColor": "#e66" } },
          "icon_scaling": { "field": "id", "scaleFactor": 4, "icon": true, "maxScale": 3 }
        }
      }
    }
  }
}
```

[^featurestyle]: featureStyle.mjs iconScalingStyle
[^parser]: styleParser.mjs icon_scaling.fields
[^layerstyle]: ui/elements/layerStyle.mjs icon_scaling()
