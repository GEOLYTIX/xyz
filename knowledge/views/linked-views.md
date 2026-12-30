---
type: Guide
title: Report views
description: How layers and locations link to a report view with the location's params, and how a report script shows a location's entries, dataviews and maps; use when building a printable report or a location dashboard.
resource: ../../apps/ui/lib/elements/reportLink.mjs
tags: [views, report, location, ui, guide]
status: draft
x-xyz-keys:
  - { key: entry.report, type: object }
  - { key: entry.report.template, type: string, description: The view template of the report. }
  - { key: entry.report.label, type: string }
  - { key: entry.report.dialog, type: boolean }
  - { key: entry.params, type: object, open: true, description: URL params added to the link of a report. }
  - { key: entry.icon, type: string, description: 'Material Symbol of a link; defaults to description for a report.' }
  - { key: entry.icon_name, type: string, deprecated: entry.icon, description: Not read. }
  - { key: entry.icon_class, type: string, description: CSS classes added to the icon of a link. }
  - { key: entry.link_class, type: string, description: CSS classes added to a link. }
  - { key: entry.data_id, type: string, default: report-link, description: The data-id attribute of a link. }
  - { key: entry.dialog, type: boolean, description: 'Open a link in an iframe dialog, on mobile too; overrides report.dialog.' }
  - { key: entry.report_params, type: object, open: true, description: 'Report config of a report entry; not read by the core, see report_params.' }
  - { key: layer.reports, type: object, nullable: false, description: 'The reports panel; omit it to have none, as the panel fails on null.' }
  - { key: layer.reports.*, type: [object, boolean], nullable: false, description: 'A link with the keys of a link entry, and template for report.template; a boolean is skipped. The panel fails on null.' }
  - { key: layer.reports.*.template, type: string }
  - { key: layer.reports.*.label, type: string, description: Defaults to the key of the report. }
  - { key: layer.reports.*.params, type: object, open: true }
  - { key: layer.reports.*.url, type: string, description: The link of a report without template. }
  - { key: layer.reports.*.icon, type: string, description: Material Symbol of the link; defaults to description. }
  - { key: layer.reports.*.icon_name, type: string, deprecated: layer.reports.*.icon, description: Not read. }
  - { key: layer.reports.*.icon_class, type: string, description: CSS classes added to the icon. }
  - { key: layer.reports.*.link_class, type: string, description: CSS classes added to the link. }
  - { key: layer.reports.*.data_id, type: string, default: report-link }
  - { key: layer.reports.*.dialog, type: boolean, description: 'Open the link in an iframe dialog, on mobile too.' }
  - { key: layer.reports.drawer, type: boolean, nullable: false }
  - { key: layer.reports.popout, type: boolean, nullable: false }
  - { key: layer.reports.classList, type: string, deprecated: true, description: 'Not supported: taken for a report, which fails the layer view (#3145). Remove it.' }
  - { key: layer.reports.dialog, type: [boolean, object], open: true, nullable: false, description: 'true, or the options of the reports dialog; an object is also taken for a report, which warns (#3145).' }
  - { key: layer.report_params, type: object, open: true, description: 'Config of the report scripts, eg. title and pages; not read by the core.' }
sources:
  - id: wiki
    resource: https://github.com/GEOLYTIX/xyz/wiki/Application-Views/3fc379b7ada42dff57f19e9f28694868e5a17cac
    x-xyz-revision: 3fc379b7ada42dff57f19e9f28694868e5a17cac
  - id: link
    resource: ../../apps/ui/lib/elements/reportLink.mjs
  - id: panel
    resource: ../../apps/ui/lib/layers/panels/reports.mjs
  - id: infoj
    resource: ../../apps/ui/lib/locations/infoj.mjs
  - id: dataview
    resource: ../../apps/ui/lib/locations/entries/dataview.mjs
  - id: get
    resource: ../../apps/mapp/lib/location/get.mjs
  - resource: ../../apps/ui/lib/locations/entries/link.mjs
  - resource: ../../apps/ui/lib/layers/legends/_legends.mjs
  - resource: ../../apps/ui/tests/elements/reportLink.test.mjs
  - resource: ../../apps/ui/tests/layers/panels/reports.test.mjs
  - resource: ../../apps/ui/tests/locations/entries/dataview.test.mjs
  - resource: ../../apps/ui/tests/locations/entries/link.test.mjs
---
# Report views

A report is a [custom view](custom-views.md) for one location or layer,
often laid out for printing. The default view links to it with the
location's params; the report script loads the location again.

## Linking to a report

A location entry of `type: link` with a `report` object, or a layer's
`reports` object, renders a link to the view:[^link]

```json
{
  "type": "link",
  "report": { "template": "site_report", "label": "Site report" }
}
```

```json
"reports": { "site_report": { "template": "site_report" } }
```

The link opens
`${DIR}/view?template=site_report&locale=…&layer=…&id=…&lat=…&lng=…&z=…`
in a new tab. `id` is only set for a location. A `params` object adds more
URL params. `report.dialog: true` opens the view in an iframe dialog
instead, except on mobile; `dialog` on the entry does so on mobile too. `icon`,
`icon_class` and `link_class` style the link; `icon_name` is not read. A layer
report takes these keys, with `template` for `report.template`. `type: report`
is a legacy alias of `link`; see [entry types](../workspace/location/entry-types.md).
`layer.reports.drawer: false` shows the layer's links without a drawer;
`layer.reports.classList` fails the layer view (#3145).[^panel]

## Report script

The script of a location report, after the head of the custom view example.
The page has `#map`, `#info` and `#chart` elements.

```js
const { locale: key, layer: layerKey, id } = mapp.hooks.current;

const locale = await mapp.utils.xhr(
  `${mapp.host}/api/workspace/locale?locale=${key}&layers=true`);
// Without hooks the report does not rewrite its own URL.
const mapview = await mapp.Mapview({
  target: document.getElementById('map'), locale });
await mapview.addLayer(locale.layers.filter(
  (layer) => ['base', layerKey].includes(layer.key)));
const location = await mapp.location.get({
  layer: mapview.layers[layerKey], id });
// A report is read only.
location.infoj.forEach((entry) => delete entry.edit);
// Entries in this order: two fields and a dataview with target "chart".
document.getElementById('info').append(
  mapp.ui.locations.infoj(location, ['name', 'size', 'sales_chart']));
location.flyTo();
```

- `mapp.ui.locations.infoj(location, order)` returns the entries as a grid.
  `order` holds entry `key`, `field` or `query` strings, which select and
  order the entries, or entry objects which are added as they are.[^infoj]
- A dataview entry whose `target` is the id of an element in the page is
  always shown in that element.[^dataview] Charts and tables need the
  chartjs or tabulator plugin; see [dataviews](../workspace/dataviews.md).
- `mapp.ui.layers.legends[layer.style.theme.type](layer)` returns a legend
  element for a map in the report.
- `location.flyTo()` fits the map to the location's geometries.
- A JSON layer with `format: geojson` and `features` can show geometries
  from the location's entries on the report map.
- `layer.report_params` configures report scripts; the core only carries it.
  The standard report modules merge the `report_params` of the report entry
  which links the opened template into the layer's, one config per report.
- `@media print` and `@page` rules in the view's style block lay out the
  printed pages.

## Pitfalls

- `layer.reports` and `entry.report` pass the map state in the URL, but the
  report loads the locale and layer itself, as the user's roles allow.
- An entry with `skipEntry: true` is skipped by `infoj`. To show a hidden
  dataview entry, call `mapp.ui.Dataview(entry)` and its `update()`.
- `mapp.location.get` returns `undefined` for a layer without `infoj`.
- Report links are built from `mapp.hooks.current`. A mapview without
  `hooks` gives no `lat`, `lng` and `z`.
- Interactions belong to the mapview, eg. `mapview.interactions.highlight()`.
  Ui elements are DOM nodes: add them with `append(dropdown)`, not `innerHTML`.

[^link]: elements/reportLink.mjs and locations/entries/link.mjs
[^panel]: layers/panels/reports.mjs
[^infoj]: locations/infoj.mjs infoj_orderMap
[^dataview]: locations/entries/dataview.mjs assignTargetFromString
