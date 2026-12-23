---
type: Workspace Key
title: Point icons
description: style.icon symbols, image URLs and SVG templates, and their legend symbol; use to draw point features.
resource: ../../../../apps/mapp/lib/utils/svgSymbols.mjs
tags: [workspace, layer, style, icon, mapp]
status: draft
x-xyz-keys:
  - { key: style.icon, type: [object, array], repeatable: true, description: 'An icon, or an array of icons drawn on top of each other.' }
  - { key: style.icon.type, type: string, default: dot, examples: [dot, target, triangle, square, diamond, semiCircle, markerLetter, markerColor, circle, template], description: The mapp.utils.svgSymbols method drawn when the icon has no url. Plugins add values to the registry; see plugins/extension-points.md. }
  - { key: style.icon.url, type: string, description: Image or SVG URL; takes precedence over type. }
  - { key: style.icon.svg, type: string, deprecated: style.icon.url }
  - { key: style.icon.scale, type: number, default: 1 }
  - { key: style.icon.anchor, type: array, default: [0.5, 0.5], description: "Icon anchor as [x, y] fractions of the icon size." }
  - { key: style.icon.legendScale, type: number, default: 1, description: 'Scales the legend symbol of an icon array; only read from its first icon.' }
  - { key: style.icon.legendAnchor, type: array, default: [0.5, 0.5], description: 'Anchor of an icon in the legend symbol of an icon array, as fractions.' }
  - { key: style.icon.align, type: string, deprecated: true, description: Not read; only the retired ui_elements plugin read it. Remove it. }
  - { key: style.icon.fillColor, type: string, description: 'Fill of the dot, target, triangle, square, diamond and semiCircle symbols.' }
  - { key: style.icon.layers, type: object, description: 'Inner rings of the dot-like symbols, a map of size fractions (0 to 1) to colours.' }
  - { key: style.icon.layers.*, type: string }
  - { key: style.icon.strokeColor, type: string, default: "#333", description: Ring colour of the circle symbol. }
  - { key: style.icon.strokeWidth, type: number, default: 1, minimum: 0, description: Ring width of the circle symbol. }
  - { key: style.icon.color, type: string, description: Marker colour of the markerLetter symbol. }
  - { key: style.icon.letter, type: string, description: Text in the markerLetter symbol. }
  - { key: style.icon.colorMarker, type: string, description: Marker colour of the markerColor symbol. }
  - { key: style.icon.colorDot, type: string, description: Dot colour of the markerColor symbol. }
  - { key: style.icon.template, type: string, required: { when: { style.icon.type: template } }, description: Key of a locale.svgTemplates entry drawn by the template type. }
  - { key: style.icon.substitute, type: object, description: Map of strings in the SVG template to their replacements. }
  - { key: style.icon.substitute.*, type: [string, number] }
sources:
  - id: wiki
    resource: https://github.com/GEOLYTIX/xyz/wiki/Workspace-Configuration/3fc379b7ada42dff57f19e9f28694868e5a17cac
    x-xyz-revision: 3fc379b7ada42dff57f19e9f28694868e5a17cac
  - id: symbols
    resource: ../../../../apps/mapp/lib/utils/svgSymbols.mjs
  - id: olstyle
    resource: ../../../../apps/mapp/lib/utils/olStyle.mjs
  - id: parser
    resource: ../../../../apps/mapp/lib/layer/styleParser.mjs
  - id: legendicon
    resource: ../../../../apps/ui/lib/elements/legendIcon.mjs
  - resource: ../../../../apps/mapp/tests/utils/svgSymbols.test.mjs
  - resource: ../../../../apps/mapp/tests/utils/olStyle.test.mjs
---
# Point icons

A point feature is drawn with the `icon` of its [feature style](feature-style.md):
an object, or an array of icons drawn on top of each other.

## Icons

- `url` draws an image or SVG from a URL. The legacy `svg` is copied to
  `url`.[^parser]
- Without `url`, `type` (default `dot`) draws a built-in SVG symbol. An
  unknown type throws for every feature.[^olstyle]
  - `dot`, `target`, `triangle`, `square`, `diamond` and `semiCircle` are
    filled with `fillColor` (white) and draw inner shapes from `layers`, a map
    of size fractions to colours, eg. `{ "0.5": "#fff" }`.
  - `circle` is an outline of `strokeColor` and `strokeWidth`; `markerLetter`
    a pin of `color` with a `letter`; `markerColor` a pin of `colorMarker`
    with a dot of `colorDot`.
  - `template` draws the `locale.svgTemplates` entry named by `template`,
    replacing each `substitute` key in the SVG string with its value. Without
    a loaded template the icon is not drawn.[^symbols] See [mapview
    configuration](../../locale/view.md).
- `scale` scales the icon; `anchor` positions it, `[0.5, 0.5]` by default.

The rendered scale is `icon.scale` multiplied by the feature style `scale`,
`highlightScale`, and the cluster, field and zoom scales computed per
feature.[^olstyle] See [icon scaling](icon-scaling.md).

## Legend symbol

The legend draws the icons of an array on top of each other, at their `scale`.
`legendScale` of the first icon also scales all of them, eg. to fit a large
icon into the legend. `legendAnchor` positions each icon, which is centred by
default; the `anchor` is not used.[^legendicon]

## Pitfalls

- `legendScale` and `legendAnchor` have no effect on a single icon object, which
  always fits the legend, nor `legendScale` on later icons of an array.
- `type` and its symbol keys are ignored when `url` is set. A theme category
  icon without either is merged with the default icon.

# Examples

Retail points as lettered markers, drawn as a white dot when highlighted.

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
        "style": {
          "default": {
            "icon": {
              "type": "markerLetter",
              "color": "#e66",
              "letter": "R",
              "anchor": [0.5, 1]
            }
          },
          "highlight": { "icon": { "type": "dot", "fillColor": "#fff" } }
        }
      }
    }
  }
}
```

[^symbols]: utils/svgSymbols.mjs
[^olstyle]: utils/olStyle.mjs iconStyle
[^parser]: styleParser.mjs iconUrlSVG
[^legendicon]: ui/elements/legendIcon.mjs createIconFromArray
