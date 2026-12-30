---
type: Guide
title: Authoring and validation
description: Maintain small source-linked concepts with reviewable provenance and local checks.
tags: [documentation, workflow]
status: draft
sources:
  - resource: https://github.com/open-knowledge-format/open-knowledge-format/blob/527e81aff55992be21507e97004286789126f88c/SPEC.md
  - resource: ../../utils/knowledge/validate.mjs
---
# Authoring and validation

1. Read the nearest index and relevant source code and tests. Add one concept per
   topic, with YAML frontmatter containing a nonempty `type` string.
2. Add `title`, `description`, `tags`, `status` and source references where useful.
   Keep new migrations `draft` until reviewed. Name XYZ metadata fields
   `x-xyz-<name>`, the OKF v0.3 extension key form, and document their purpose
   here. Existing unknown fields must be preserved.
3. Use relative Markdown links for navigation and repository source references.
   A leading `/` is relative to `knowledge/`; any other path resolves from the
   concept's directory, for links and metadata paths alike. Source scope descriptions are legal
   OKF, but use explicit `./`, `../` or `/` prefixes for local metadata paths so
   the validator can distinguish them from descriptions.
4. Update the directory index and root log when adding or changing a topic.
   Only the root index may have frontmatter: the bundle metadata `okf_version`,
   `title` and `description`. Subdirectory indexes and logs have no frontmatter. Log date headings use `YYYY-MM-DD`, newest first.
5. Run `pnpm knowledge:check`. `pnpm knowledge:find <term>` looks up the
   concepts for a workspace key or its last name, environment variable, module
   path or word. When changing validation, also run `pnpm knowledge:test`.

Write for agents that look facts up and for people that review: record what
code cannot tell (intent, rules, cross-app flow, constraints, pitfalls). Split
a concept by topic before 150 lines. Index descriptions say when to use it.
Footnotes whose label is a `sources[].id` attribute individual claims.

## Workspace Key concepts

A concept owns a group of keys which are configured together, and lists them
in `x-xyz-keys`:

```yaml
x-xyz-keys:
  - { key: layer.filter.current, type: object, default: {} }
  - key: layer.filter.include
    type: array
    requires: [layer.infoj]
    formats: [wkt, mvt]   # only when the key is limited to some layer formats
```

- `key` (required) is a path from one of `workspace`, `locale`, `layer`,
  `style`, `theme`, `entry`, `dataview` or `filter`. `*` is a named map entry and `[]`
  an array item, eg. `locale.layers.*`, `layer.infoj[]`. In `{ … }` flow
  mappings, quote a path with `[]` or `*`, and a description with a comma.
- `type` (required) is one or a list of `string`, `number`, `integer`,
  `boolean`, `object` and `array`.
- `default`, `formats` and `requires` are filled in when known. `formats` are
  keys of the MAPP format registry, checked as warnings on composed layers;
  `requires` are keys a concept owns, advisory; use `required` where it fails.
- `description` says what the key does, `enum` lists its only valid values,
  which the schema enforces, and `deprecated` is `true` or names its successor.
- `examples` lists the known values of a key which selects a method from a
  registry plugins extend, eg. `layer.format` or `entry.type`; the schema
  accepts other values. Use `enum` only for a set plugins cannot extend. See
  [extension points](../plugins/extension-points.md).
- `pattern` (a regular expression for strings) and `minimum`/`maximum` (for
  numbers) constrain values where the code fails outside them. Constrain
  array items with an entry for the item, eg. `locale.mapviewControls[]`.
- `required` is `true`, or names the sibling values (`when`) or set sibling
  keys (`with`) which make the key required, and the siblings which satisfy
  it instead (`or`): `{ when: { layer.format: tiles } }`, `{ with: [layer.draw] }`.
  It describes the composed object: a layer or locale with a `template(s)`
  key or inside one, and layers of a locale with a `locale.layer`, are exempt.
  Keys without `required: true` accept `null` as unset; `nullable: false` refuses it.
- `open: true` keeps a documented object open in the strict schema, eg. for
  library options. An object with no documented keys is always open.
- `repeatable: true` lets a key of types object and array also be an array of
  its object form, eg. `style.icon`; without it the array items are open.
- `ref` names the root whose keys the value, or the items of an array, have,
  eg. `ref: layer` on `locale.layers.*`, `ref: style` on a style category.
- `refs` maps values of a key to another root, not workspace, whose named
  keys its object then also has, eg. `refs: { layer: layer }` on `entry.type`.
  That root wins for keys both have, except template and role keys and the
  `TYPED_KEYS` of schema.mjs, eg. `featureSet` on a layer entry; its
  `required` rules do not apply.
- Each key has exactly one owner; the checker fails on a second.

Constrain only what the code enforces or fails on, and cite it in the body.
Deployment rules, such as hex-only colours, belong in a schema of that
deployment which extends the generated one with `allOf`.

`pnpm knowledge:schema` generates two schemas from all `x-xyz-keys`; commit
them with the concepts:

- `knowledge/workspace/workspace.schema.json` allows unknown keys; editors
  validate with it. It checks documented keys strictly by JSON type, `enum`
  and pattern, so a value the XYZ API coerces or ignores can fail it.
- `knowledge/workspace/workspace.strict.schema.json` is the contract for
  generated workspaces. It rejects undocumented keys in documented objects and
  enforces `required`. Agents validate generated workspaces with it.

Both check a workspace before composition; the check also validates it
composed. Neither is a review; see [knowledge checks](checks.md).

End the concept with `# Examples` and a complete, minimal JSON workspace in a
`json` code block. Use the devdb tables (`packages/devdb/seed`) and the
`DEVDB` connection, so tests and demos can run the example.

## Feature concepts

Use the headings Behaviour, Flow, Where to change, Tests and Pitfalls. Cite the
test proving each rule in Behaviour. List the modules in Flow in call order
across the ui, mapp and XYZ apps.

## Environment Variable concepts

List the variables a concept documents in `x-xyz-variables`, an XYZ extension
field. Entries are exact names or a `PREFIX_*` family, eg. `[OTEL_*]`. Group
variables that are configured together into one concept, and link the module
that reads them as `resource` with its tests in `sources`.

## Provenance and review

Record each migrated Wiki page in `sources` as `…/wiki/<Page>/<revision>` (the
bare page URL shows the generated stub) with the revision in `x-xyz-revision`,
an XYZ extension which does not replace OKF timestamps. Record current
implementation and relevant tests separately.

State what the code does now. Do not compare it with the retired Wiki.

Record `generated` and `verified` as the [actor convention](../decisions/actor-convention.md)
says: `verified` only for a maintainer's content review, as
`human:<github-handle>`, with `status: stable` in the same change. A format or
link check verifies nothing. Under OKF v0.3 a verification earlier than
`generated.at` no longer counts, so rewriting reviewed content needs a new review.

## Checks

`pnpm knowledge:check` fails on malformed concepts and metadata, broken local
links and source paths, and environment variables without a concept. See
[knowledge checks](checks.md) for every rule and what is not checked.

## Publishing

The bundle is published as the [knowledge portal](https://geolytix.github.io/xyz/);
see [documentation publishing](../decisions/documentation-publishing.md). The
sidebar follows the directory indexes, in their order. Indent an index item
under another to nest it, eg. the npm package under MAPP; nest a concept only
under one in the same directory. Preview a change with
`pnpm knowledge:site:dev`; `pnpm knowledge:site:build` fails on dead links.
