# Spectrum UI prototype

The spectrum-ui app is a prototype port of the [MAPP.UI app](../ui/README.md) on [Adobe Spectrum Web Components](https://opensource.adobe.com/spectrum-web-components/) (Generation 1, Apache 2.0). It exists to evaluate the look and feel of Spectrum with the default view, see [#3182](https://github.com/GEOLYTIX/xyz/issues/3182). It is not an approved library selection and is not released.

The app is a copy of `apps/ui/lib` and `apps/ui/css`. Only the general-purpose controls are replaced; the mapping-specific elements (layer and location views, legends, drawers, dialogs, dataviews) are unchanged.

| MAPP.UI element | Spectrum element |
|---|---|
| `dropdown` single select | `<sp-picker>` |
| `dropdown` multi select | `<sp-action-button>` + `<sp-popover>` + `<sp-menu selects="multiple">` |
| `dropdown` search | `<sp-combobox autocomplete="list">` |
| `pills` | `<sp-tags>` / `<sp-tag deletable>` |
| `slider` | `<sp-slider>` with the numericInput |
| `slider_ab` | `<sp-slider>` with two `<sp-slider-handle>` |
| `chkbox` | `<sp-checkbox>` |
| `control` tabs | `<sp-tabs quiet>` / `<sp-tab>` |
| `searchbox` | `<sp-search>` |
| `toast` | `<sp-toast>` with `<sp-button>` actions |
| layer display toggle | `<sp-switch>` |
| `dark_mode` plugin | `<sp-theme color="dark">` |

The params, callbacks and return values of the elements are kept. A `chkbox` returns the `sp-checkbox` element, so consumers read and set its `checked` property instead of the nested input.

## Theme

The view wraps the application in `<sp-theme system="spectrum-two" color="light" scale="medium">`. The theme element has `display: contents` and keeps the body grid layout of the default view.

[css/base/_spectrum.css](css/base/_spectrum.css) maps the mapp colour properties, eg. `--color-primary` and `--color-base`, to Spectrum tokens on the theme element. The mapp elements outside the replaced controls follow the Spectrum light and dark colours. A theme set with `mapp.ui.utils.cssColourTheme.setTheme()` is assigned to the theme element and overrides the mapping.

The global `*` reset of `_globals.css` excludes the Spectrum elements. Light DOM rules win over the `:host` rules of a shadow root, and the reset would remove eg. the padding of menu items.

## Build

```bash
pnpm build --filter=@geolytix/mapp-spectrum-ui
```

The build writes `public/js/lib/spectrum-ui.js` and `public/css/spectrum-ui.css`. Code splitting is disabled; Spectrum imports the overlay tray and tooltip dynamically.

## View

The `spectrum_view` template loads [public/views/_spectrum.html](../../public/views/_spectrum.html), the default view with the spectrum bundle, stylesheet and theme element:

```
/view?template=spectrum_view
```

The testhost serves the XYZ API but redirects only the `ui.js` bundle to source, so build the app first. The [spectrum_ui workspace](../../packages/testhost/workspaces/spectrum_ui.json) has a locale with every replaced control: multi select, pills and search dropdowns, range sliders, checkboxes, theme and hover pickers, and the searchbox. The `spectrum_dataviews` locale adds the published chartjs and tabulator plugins: country and store tables and charts in the tabview, and a chart and a nearest stores table in the location views. The plugins load Chart.js and Tabulator from esm.sh, so the view needs internet access.

```bash
pnpm build --filter=@geolytix/mapp --filter=@geolytix/mapp-spectrum-ui
pnpm testview --workspace=packages/testhost/workspaces/spectrum_ui.json
# http://127.0.0.1:3001/view?template=spectrum_view&locale=spectrum
# http://127.0.0.1:3001/view?locale=spectrum   (MAPP.UI for comparison)
# http://127.0.0.1:3001/view?template=spectrum_view&locale=spectrum_dataviews
```

## Findings

- Bundle: `spectrum-ui.js` is 1.36 MB minified (234 kB gzip) against 144 kB for `ui.js`. The spectrum-two theme tokens account for about 400 kB of source.
- The light DOM reset rules of the ui stylesheet override Spectrum host styles and must exclude the Spectrum elements.
- A Gen 1 `sp-picker` has no multiple selection and there is no multi select combobox. The multi select is composed from an action button, popover and menu.
- Spectrum components are styled only inside `<sp-theme>`. Elements appended to `document.body` must be appended to the theme element, see `mapp.ui.spectrum.themeRoot()`.
- The range slider does not fill the track between the two handles.
- The Adobe Clean font of Spectrum is not bundled; the theme falls back to the system sans-serif font stack.

There are no tests for the prototype.
