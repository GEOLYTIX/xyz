---
type: Workspace Key
title: Layer cluster
description: layer.cluster clusters point features either in the browser by pixel distance or in PostGIS by grid resolution; use for dense point layers.
resource: ../../../apps/mapp/lib/layer/format/vector.mjs
tags: [workspace, layer, mapp, cluster]
status: draft
x-xyz-keys:
  - { key: layer.cluster, type: object, formats: [wkt, geojson, cluster, vector] }
  - key: layer.cluster.distance
    type: number
    minimum: 1
    recommended: { minimum: 10 }
    formats: [wkt, geojson, vector]
    description: Browser clustering distance in pixels; below 1 the cluster configuration is removed. About twice the icon diameter keeps clusters selectable; below 10 is warned on. Excludes resolution.
  - key: layer.cluster.resolution
    type: number
    formats: [wkt, geojson, cluster, vector]
    requires: [layer.geom, layer.srid]
    description: Database cluster grid size as a fraction of the tile width at the current zoom; must be greater than 0. Excludes distance.
  - { key: layer.cluster.hexgrid, type: boolean, formats: [wkt, geojson, cluster, vector], description: Clusters on a hexagon grid with the cluster_hex template. }
  - { key: layer.cluster.label, type: string }
sources:
  - id: wiki
    resource: https://github.com/GEOLYTIX/xyz/wiki/Workspace-Configuration/3fc379b7ada42dff57f19e9f28694868e5a17cac
    x-xyz-revision: 3fc379b7ada42dff57f19e9f28694868e5a17cac
  - id: vector
    resource: ../../../apps/mapp/lib/layer/format/vector.mjs
  - id: templates
    resource: ../../../apps/xyz/mod/workspace/templates/cluster.js
  - resource: ../../../apps/xyz/mod/workspace/templates/cluster_hex.js
  - id: display
    resource: ../../../apps/mapp/tests/layer/format/clusterDisplay.test.mjs
  - resource: ../../../apps/mapp/lib/mapview/interactions/highlight.mjs
  - id: vector-test
    resource: ../../../apps/mapp/tests/layer/format/vector.test.mjs
---
# Layer cluster

A point layer clusters in one of two ways. Set exactly one of `distance` and
`resolution`; with both or neither the cluster configuration is ignored with a
warning.[^vector]

**Browser clustering** with `distance`: all features are loaded and Openlayers
merges features closer than `distance` pixels. A `distance` below 1 removes
the cluster configuration. Use it for layers with up to a few thousand
features.

**Database clustering** with `resolution`: PostGIS aggregates features on a
grid whose cell size is `resolution` times the tile width at the current zoom.
The MAPP library then sets `format` to `cluster`, `params.viewport` and
`params.z`, and the query template to `cluster`, or `cluster_hex` with
`hexgrid`.[^templates] Use it for large tables.

- `resolution` must be a number greater than 0, and `srid` must not be
  `"4326"`.
- Configure `resolution` and `hexgrid` on a `wkt`, `geojson` or `vector`
  layer. The `cluster` format is set by the MAPP library in the browser, so
  a composed workspace still has the configured format. The cluster rows are
  parsed with the `cluster` feature format unless `featureFormat` is
  configured.[^vector-test]
- `label` names the field which lists the locations of a clicked cluster.
- Cluster icons and their scaling belong to the layer style: `style.cluster`
  grows icons with `clusterScale`, the largest cluster to `1 + clusterScale`
  times the location icon; see [feature styles](style/feature-style.md).

## Cluster distance and the icon size

Clustering exists to draw fewer icons and to keep each one selectable. Choose
`distance` from the rendered icon, not from the data:

- The built-in symbols are 24 pixels, `semiCircle` 30, scaled by
  `icon.scale` and the style `scale`; see [point icons](style/icons.md).
- Openlayers draws a cluster at the centre of the features it merged and does
  not keep clusters `distance` apart. Clusters are drawn closer than
  `distance`, at low zoom about a third of it.
- A click opens the cluster under the pointer, within the 5 pixel hit
  tolerance of the highlight interaction.[^highlight] Overlapping icons can
  not be told apart.

Set `distance` to about twice the diameter of a location icon, 48 to 50
pixels for the built-in symbols at scale 1. The example is tested from zoom 8
to 13, and a click lists a cluster's locations by `label`.[^display] Icons
with irregular shapes may overlap at their edges; a problem is an icon which
mostly covers another, by more than half the smaller icon. Two dense clusters
can drift into each other: at zoom 9 one pair does, shares its pixel and can
not be told apart. Every other cluster is the only feature at its pixel. No
`distance` prevents this; a larger one makes it rarer. At 25 pixels some clusters share their pixel with another. At 1
pixel nearly every location is drawn as its own icon and more than half of
them overlap. The [knowledge checks](../../workflows/checks.md) warn on a
`distance` below 10, but do not render examples or compare `distance` with
the icon size; the MAPP library test does.

## Pitfalls

- The schema minimum of `distance` is 1, but a `distance` below the icon size
  draws a mass of overlapping icons without geography which can not be
  selected. Larger icons need a larger `distance`. `knowledge:check` warns
  on a `distance` below 10 in the examples and test workspaces; no icon is
  that small.
- A cluster of a layer with `infoj` stays selectable when the layer is cloned
  by a layer entry. Set `selectable: false` on the entry to stop it; see
  [layer display](display.md#selecting-features).
- Database clustering always restricts queries to the viewport, so it needs
  `geom` and `srid` and returns nothing without a map extent.
- The `4326` check compares the string `"4326"`; a numeric `srid` of 4326
  passes it and clusters degrees as if they were metres.
- The grid cell is `resolution` × 40075016.68 / 2^z metres, rounded down to
  an integer. A cell below 1 metre at the deepest zoom divides by zero in
  the query, so keep `resolution` × 40075016.68 / 2^maxZoom ≥ 1.

# Examples

Browser clustering of the devdb retail points within 50 pixels, about twice
the 24 pixel dot. Clusters grow up to twice the size of a location.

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
        "cluster": { "distance": 50, "label": "store_name" },
        "infoj": [{ "title": "Name", "field": "store_name" }],
        "style": {
          "default": { "icon": { "type": "dot", "fillColor": "#13336B" } },
          "cluster": {
            "clusterScale": 1,
            "icon": { "type": "dot", "fillColor": "#E6FFFF" }
          }
        }
      }
    }
  }
}
```

[^vector]: layer/format/vector.mjs clusterConfig
[^templates]: templates/cluster.js and cluster_hex.js
[^highlight]: mapview/interactions/highlight.mjs
[^display]: tests/layer/format/clusterDisplay.test.mjs renders the example
[^vector-test]: mapp tests/layer/format/vector.test.mjs
