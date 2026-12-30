---
type: Workspace Key
title: Number format
description: How numeric and integer entries format their value with formatterParams and round, and how to migrate number options placed directly in formatterParams; use when the check warns about a formatterParams key.
resource: ../../../apps/mapp/lib/utils/numericFormatter.mjs
tags: [workspace, location, infoj, number, migration]
status: draft
x-xyz-keys:
  - { key: entry.formatterParams, type: object, description: 'Number format; null shows the number unformatted.' }
  - { key: entry.formatterParams.locale, type: string, description: 'Language tag, eg. de-DE; defaults to the mapp.language if there are no formatterParams, otherwise to the browser language.' }
  - { key: entry.formatterParams.options, type: object, open: true, description: Options of Intl.NumberFormat. }
  - { key: entry.round, type: integer, minimum: 0, description: Maximum fraction digits unless formatterParams.options sets them; defaults to 2 and to 0 for an integer. }
  - { key: entry.formatterParams.precision, type: [integer, boolean], deprecated: entry.round, description: 'Not read; a Tabulator option.' }
  - { key: entry.formatterParams.symbol, type: string, deprecated: true, description: 'Not read; a Tabulator option. Set options.style currency and options.currency.' }
  - { key: entry.formatterParams.symbolAfter, type: [boolean, string], deprecated: true, description: 'Not read; a Tabulator option. The locale places the currency symbol.' }
  - { key: entry.formatterParams.decimal, type: string, deprecated: true, description: 'Not read; a Tabulator option. The locale sets the decimal separator.' }
  - { key: entry.formatterParams.thousand, type: [string, boolean], deprecated: true, description: 'Not read; a Tabulator option. The locale sets the grouping; options.useGrouping turns it off.' }
  - { key: entry.formatterParams.negativeSign, type: [string, boolean], deprecated: true, description: 'Not read; a Tabulator option. options.signDisplay sets the sign.' }
  - { key: entry.formatterParams.style, type: string, deprecated: entry.formatterParams.options.style, description: Not read. }
  - { key: entry.formatterParams.currency, type: string, deprecated: entry.formatterParams.options.currency, description: Not read. }
  - { key: entry.formatterParams.currencyDisplay, type: string, deprecated: entry.formatterParams.options.currencyDisplay, description: Not read. }
  - { key: entry.formatterParams.unit, type: string, deprecated: entry.formatterParams.options.unit, description: Not read. }
  - { key: entry.formatterParams.unitDisplay, type: string, deprecated: entry.formatterParams.options.unitDisplay, description: Not read. }
  - { key: entry.formatterParams.notation, type: string, deprecated: entry.formatterParams.options.notation, description: Not read. }
  - { key: entry.formatterParams.compactDisplay, type: string, deprecated: entry.formatterParams.options.compactDisplay, description: Not read. }
  - { key: entry.formatterParams.signDisplay, type: string, deprecated: entry.formatterParams.options.signDisplay, description: Not read. }
  - { key: entry.formatterParams.useGrouping, type: [boolean, string], deprecated: entry.formatterParams.options.useGrouping, description: Not read. }
  - { key: entry.formatterParams.minimumIntegerDigits, type: integer, deprecated: entry.formatterParams.options.minimumIntegerDigits, description: Not read. }
  - { key: entry.formatterParams.minimumFractionDigits, type: integer, deprecated: entry.formatterParams.options.minimumFractionDigits, description: Not read. }
  - { key: entry.formatterParams.maximumFractionDigits, type: integer, deprecated: entry.formatterParams.options.maximumFractionDigits, description: Not read. }
  - { key: entry.formatterParams.minimumSignificantDigits, type: integer, deprecated: entry.formatterParams.options.minimumSignificantDigits, description: Not read. }
  - { key: entry.formatterParams.maximumSignificantDigits, type: integer, deprecated: entry.formatterParams.options.maximumSignificantDigits, description: Not read. }
sources:
  - id: numeric
    resource: ../../../apps/mapp/lib/utils/numericFormatter.mjs
  - id: entry
    resource: ../../../apps/ui/lib/locations/entries/numeric.mjs
  - id: input
    resource: ../../../apps/ui/lib/elements/numericInput.mjs
  - resource: ../../../apps/mapp/tests/utils/numericFormatter.test.mjs
  - resource: ../../../apps/ui/tests/locations/entries/numeric.test.mjs
---
# Number format

A `numeric` or `integer` [entry](entry-types.md) shows its value as
`new Intl.NumberFormat(formatterParams.locale, formatterParams.options)`, with
`prefix` and `suffix` around it.[^numeric] The edit input formats the value the
same way.[^entry]

- `formatterParams.locale` defaults to `mapp.language` when there are no
  `formatterParams`, and otherwise to the browser language.
- `formatterParams.options` holds the options of `Intl.NumberFormat`, eg.
  `style`, `currency` or `notation`.
- `options.maximumFractionDigits` defaults to `round`, else 0 for an
  `integer` and 2 for a `numeric` entry.
- `formatterParams: null` shows the number as it is, without grouping.

`formatterParams` has only `locale` and `options`. Any other key in it is
ignored.

## Migrating options in formatterParams

`Intl.NumberFormat` options placed directly in `formatterParams` have no effect,
and the check warns about them as deprecated keys, naming the key to use;
an option not listed here is reported as undocumented. Move each one so it
takes effect:

| Found | Change |
| --- | --- |
| An `Intl.NumberFormat` option, eg. `formatterParams.style` | Move it to `formatterParams.options`; see [editable entries](#editable-entries) |
| `formatterParams.precision: N`, a Tabulator option | Set `round: N`; add `options.minimumFractionDigits: N` for fixed decimals |
| `formatterParams.precision: false` | Remove it |
| A Tabulator option: `symbol`, `symbolAfter`, `decimal`, `thousand`, `negativeSign` | Remove it; set the `locale` and `options` which give that format, eg. `style: currency` and `currency: GBP` for `symbol: £` |

The display changes once the options take effect, eg. `1,234.57` becomes
`£1,235` with `style: currency`, `currency: GBP` and
`maximumFractionDigits: 0`. List the changed entries in the pull request of
the workspace, so the format can be checked in the location view.

### Editable entries

The options of an entry with `edit` also format its input. On focus the
input reads the number back from the formatted text: it removes the
`prefix`, `suffix`, grouping and every character which is not a digit,
decimal separator or minus sign.[^input] Options which change the magnitude
of the text cannot be read back:

- `style: percent` shows `0.12` as `12%`, which reads back as `12`.
- `notation: compact` or `engineering` shows `1234567` as `1.2M`, which
  reads back as `1.2`.
- `notation: scientific` shows `1234` as `1.234E3`, which reads back as
  `1.2343`.

Saving the input then stores a different value. Move these options only for
entries without `edit`. For an editable entry, remove the option, or show
the value in a second entry without `edit`, and check that a value saved from
the input is unchanged before merging. `style: currency` and `style: unit`
read back, as long as their symbols have no digits.

## Pitfalls

- A Tabulator column in `dataview.table.columns` has its own `formatterParams`,
  for the formatter of the column, eg. `precision` and `symbol` of `money`.
  Keep those; only the `formatterParams` of an infoj entry is migrated.
- `minimumFractionDigits` above the default maximum of 2, eg. 3, makes
  `Intl.NumberFormat` throw, and the entry is not shown. Set
  `maximumFractionDigits` or `round` to at least the minimum.
- An invalid option, eg. a `style: currency` without `currency`, also throws.

# Examples

The population of a country as a compact number in German.

```json
{
  "dbs": "DEVDB",
  "locale": {
    "layers": {
      "countries": {
        "format": "geojson",
        "table": "naturalearth.countries",
        "geom": "geom_4326",
        "srid": "4326",
        "qID": "id",
        "infoj": [
          { "field": "name", "title": "Name" },
          { "field": "pop_est", "title": "Population", "type": "integer", "formatterParams": { "locale": "de-DE", "options": { "notation": "compact" } } },
          { "field": "pop_est", "title": "Population, rounded", "type": "numeric", "round": 0 }
        ]
      }
    }
  }
}
```

[^numeric]: mapp utils/numericFormatter.mjs
[^entry]: ui locations/entries/numeric.mjs
[^input]: ui elements/numericInput.mjs and mapp utils/numericFormatter.mjs unformatStringValue
