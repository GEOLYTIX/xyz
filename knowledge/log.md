# Knowledge changes

## 2026-12-21

- Workspace keys found in deployment workspaces are documented
  ([#3205](https://github.com/GEOLYTIX/xyz/issues/3205)):
  - [Entry types](workspace/location/entry-types.md): a `layer` entry has the
    keys of a layer and a `dataview` entry those of a dataview, with the new
    `refs` field of `entry.type`; `round`, and `locale` and `options` of a
    date.
  - [Number format](workspace/location/number-format.md) is split from entry
    types. `formatterParams` holds `locale` and `options`; number format
    options and the Tabulator `precision` directly in it are not read. They
    are deprecated keys, so the check warns, and the concept says how to move
    them into `options`, which changes the display.
  - [Entry display](workspace/location/entry-display.md): `locationHeader`.
  - [Report views](views/linked-views.md) owns the keys of report links and
    `layer.reports`. A link reads `icon` and `icon_class`, not `icon_name`.
  - [Point icons](workspace/layer/style/icons.md): `legendScale` and
    `legendAnchor`. [Icon scaling](workspace/layer/style/icon-scaling.md) is
    split from it.
  - [Query templates](workspace/query-templates.md) is split from
    [templates](workspace/templates.md), with `value_only`, `reduce` and
    `nonblocking`.
  - [Language](views/language.md): `keyvalue_dictionary` of a locale or layer.
  - [Layer drawing](workspace/layer/draw.md): the units and radius of a circle.
    [Extension points](plugins/extension-points.md) adds the
    `mapp.ui.elements.drawing` registry.
  - [Layer features](workspace/layer/features.md): `featureLocation`.
    [Layer display](workspace/layer/display.md): `viewConfig.drawer` and the
    legacy `drawer`, `popout`, `zoomBtn` and `classList`.
  - [Layer features](workspace/layer/features.md): a layer entry sets
    `featureSet` or `featureLookup` to `true` to take them from its data; the
    entry refs to the layer keys had rejected the boolean.
  - [View](workspace/locale/view.md): `extent.east` and `extent.west` may pass
    ±180 to cross the antimeridian; the mask, the gazetteer check and
    probably viewport queries do not handle that part
    ([#3238](https://github.com/GEOLYTIX/xyz/issues/3238)).
  - [Filter dialog](workspace/layer/filter-dialog.md) is split from the
    [layer filter](workspace/layer/filter.md), with the `filter.dialog`
    options. The legacy `multi_filter` keys are deprecated, each naming the
    filter key which replaces it, and a table maps them for migration; the
    core reads only whether `multi_filter` is set.
  - [Dataview renderers](workspace/dataview-renderers.md): an entry with
    `skipEntry` is never created, so a missing renderer does not break it; an
    entry which only carries a query template keeps its `query` and drops
    `type`.
  - [Workspace and locales](workspace/locales.md): a partial layer which a
    nested locale completes is incomplete when the locale is requested on its
    own; the workspace check validates composed layers.
  - Keys which nothing reads are deprecated, so the check warns and an agent
    can remove them: `note` and `property` of an
    [infoj entry](workspace/location/infoj.md), `align` of an
    [icon](workspace/layer/style/icons.md) and `declutter` of a
    [label](workspace/layer/style/labels-hovers.md). `type` of a
    [cluster style](workspace/layer/style/feature-style.md) repeats the type of
    its icon; `panel` and `cluster_panel` in it are not read, the cluster
    panel is configured in `layer.cluster.panel`.
  - [Report views](views/linked-views.md): `report_params` of a layer or a
    report entry is open config of the report scripts, which the core only
    carries.
- [Dataviews](workspace/dataviews.md): `dataview` names the renderer and is
  required by the strict schema, also in a `dataview` entry. Selecting it by a
  `table` or `chart` object is a legacy fallback; the objects hold the options
  which the plugins document. [Dataview renderers](workspace/dataview-renderers.md)
  is split from it, with a table which maps each guess of the fallback to the
  `dataview` which keeps the renderer; a `required` finding of
  [the workspace check](workflows/workspace-check.md) points there.
- [Dataviews](workspace/dataviews.md): `false` drops a dataview which a
  template adds. `null` makes the panel throw, so the new key field
  `nullable: false` ([authoring](workflows/authoring.md)) makes the schemas
  reject it. The panel options of the dataviews and the entries and options
  of [the reports](views/linked-views.md) reject `null` too. A `classList` of
  the reports fails the layer view, and a `dialog` object of either panel is
  also taken for an entry ([#3145](https://github.com/GEOLYTIX/xyz/issues/3145)).
- [The workspace check](workflows/workspace-check.md) follows the keys which
  the type of an entry adds, so a missing `dataview` links its concept and a
  deprecated key below a `layer` entry warns.
- The schemas accept flags in `layer.dataviews`, a `theme.cat` array,
  `strokeColor: false`, an `icon_scaling.icon` object and an
  `icon_scaling.clusterScale` number.
- `pnpm knowledge:find` finds a key by its last name, eg. `legendScale`.

## 2026-12-18

- [Deployment workspace check](workflows/workspace-check.md): `--knowledge`
  adds the keys of a plugin bundle, eg. `../xyz_plugins/v5.0.0`, to the
  schema, so the plugin keys of a workspace are checked against their plugin
  concept instead of reported as missing knowledge.

## 2026-12-17

- [@geolytix/mapp package](architecture/mapp-package.md): MAPP imports the
  `ol` peer dependency and assigns the `ol` global if no `ol.js` script was
  loaded before it. A page with the script keeps its instance.
  [Custom views](views/custom-views.md) keep the script (#3208).
- [Core views](views/core-views.md), [custom views](views/custom-views.md) and
  [XYZ API](architecture/xyz-api.md): the `shared_strings` param of
  `/api/workspace/locale` returns repeated long strings once, and
  `mapp.utils.sharedStrings(locale)` restores them. `$string` is a reserved key.
- [Theme categories](workspace/layer/style/theme-categories.md): categorized
  themes match categories from an index. The `value` or `field` of a category
  must not be changed in place after the first render. A number `value` does not
  match a text feature value.

## 2026-12-16

- [Location infoj](workspace/location/infoj.md): a `fieldfx` references the
  location id as `%{id}`. In the built-in `location_get` template, `$1` is
  always the id, also on a layer with a default filter (#3222).
- [Layer filter](workspace/layer/filter.md): a SQL string `default` is inserted
  in parentheses, so an `OR` in the string can't bypass the location id.

## 2026-12-15

- [Deployment workspace check](workflows/workspace-check.md): `pnpm
  workspace:check` composes a deployment workspace offline, with `SRC_*`
  sources mapped to local folders. It validates the composed locales and
  layers against the strict schema, with the concept of each key and its
  deprecated keys. It then runs the [role check](workflows/role-check.md): for
  each role, whether the XYZ API's query handler accepts the queries of what
  the role gets, without a database, and what none of the roles reach.
  [Knowledge checks](workflows/checks.md) link it, and note that a deprecated
  key is a warning after composition.

## 2026-12-09

- [Map interactions and locations](plugins/interactions.md) is split from
  [plugin authoring](plugins/authoring.md). It owns the plugin pitfalls on
  `mapview.interactions.finish(retry)` and `location.lock(id)`, with
  examples. Locale plugins and location geometry editing link to it.
- [Location editing](workspace/location/editing.md): with
  `toggleLocationViewEdits`, a save leaves editing switched on while a map
  interaction of the location is current. Switching editing off finishes the
  interaction, and asks to confirm if the geometry has changed.
- [Plugin authoring](plugins/authoring.md): a plugin button sets its
  `active` class only after `mapview.interactions.finish()` returned `true`.
- [Plugin authoring](plugins/authoring.md) adds a pitfall: a plugin locks
  the location view with `location.lock(id)`, not the `disabled` class, and
  its interaction stays current when the location is saved or closed.
- [Locale plugins](workspace/locale/plugins.md): a plugin interaction starts
  with `mapview.interactions.finish(retry)`, which returns `false` while the
  user confirms to discard a changed location geometry.
- [Location infoj](workspace/location/infoj.md): the entries after a blocking
  geometry entry awaiting `api()` are not rendered until it re-renders the
  view.
- [Layer cluster](workspace/layer/cluster.md): `cluster.resolution` and
  `cluster.hexgrid` are read on the `wkt`, `geojson`, `cluster` and `vector`
  formats. The MAPP library sets `format` to `cluster` in the browser, so the
  composed check no longer warns on database clustering of a `wkt` layer
  (#3157).

## 2026-12-08

- [Location geometry editing](workspace/location/geometry-editing.md) is
  split from [location editing](workspace/location/editing.md), which keeps
  saving and the location view lock. The new concept documents the geometry
  entry edit keys and map interactions: saving and closing a location no
  longer finish an interaction which doesn't belong to the location, eg. a
  route measurement started while an isoline was requested, and a new
  interaction asks to confirm before it discards a modified or drawn location
  geometry.
- [Plugin authoring](plugins/authoring.md): `mapview.interactions.finish()`
  takes a `retry` function for the confirm.
- [Checks](workflows/checks.md): template objects stay open; the composed
  check warns on a key which `formats` limits to other formats than the
  composed layer's, and lists what it does not check, eg. single roles
  (#3157). [Templates](workspace/templates.md) says why.
- [Checks](workflows/checks.md): `knowledge:check` composes the combined
  examples and the complete test workspaces with the XYZ API and validates
  each composed locale and layer against the strict schema (#3157).
  Composition is offline and ignores the caller's `xyzEnv`, so remote
  sources are `err` entries and `CUSTOM_TEMPLATES` is not loaded.
  [Authoring](workflows/authoring.md): `required` takes `with`, the sibling
  keys whose presence makes a key required. A layer with `draw` requires
  `geom` ([data source](workspace/layer/data-source.md)), a `jsonb_field`
  its `jsonb_key` ([infoj](workspace/location/infoj.md)) and a template with
  `module: true` its `src` ([templates](workspace/templates.md)).
- [Checks](workflows/checks.md): a differential test runs the checker and
  Ajv 2020 on the test workspaces, examples and combined workspace, and they
  must agree on pass or fail (#3157). The checker now checks a key which a
  `$ref` and its sibling properties both declare against both, as JSON Schema
  does, eg. `theme.categories[].icon` as a style icon. In the strict schema a
  `null` key no longer meets a requirement, eg. `features: null` is not an
  alternative to a layer `table`, as the checker already treated it.
- [Monorepo](architecture/monorepo.md) lists Ajv among the root development
  dependencies.
- [Checks](workflows/checks.md): the checker validates with Ajv and
  translates its errors; a walk reports undocumented keys (#3157). A missing
  key is listed before the errors of its object's keys. Requirements are not
  reported below a layer or locale which merges a template; an entry's
  `template` and `params.template` merge nothing.
- [Authoring](workflows/authoring.md): `repeatable: true` checks the items of
  an array as the key's object form; [icons](workspace/layer/style/icons.md)
  marks `style.icon`.

## 2026-12-04

- [Session token claims](environment/jwt-claims.md): `/api/user/token`
  tokens and `/api/user/key` API keys carry the claims, with `typ` `token` and
  `api` ([#3166](https://github.com/GEOLYTIX/xyz/issues/3166)). Both values
  are reserved; processEnv warns if `JWT_TYPE` is set to either.
- [Authentication](security/authentication.md): `Authorization` header
  passwords may contain `:`, header requests do not append to the
  `access_log` or replace the session (a login POST with an `Authorization`
  header still does). They reuse the stored session, so a token requested
  with HTTP Basic credentials passes the session check, and a deleted user's cookie is cleared
  with a 401 when its session is looked up in the ACL. `apps/auth` ships without a `vercel.json`;
  [Deploy to Vercel](deployment/vercel.md) follows.
- [User accounts](environment/user-accounts.md) and
  [accounts](security/accounts.md) drop the `PASSWORD_REGEXP` JSDoc
  mismatch, which is fixed.
- [Locales](workspace/locales.md) notes that a locale request with `layers`
  composes the layers concurrently, in the order of the layer keys, so layer
  composition must not depend on another layer of the locale. The locales
  list, nested locales list and the admin compose, test and scopes methods
  compose sibling locales concurrently as well.
- [Workspace source and cache](environment/workspace.md) adds
  `PROVIDER_CONCURRENCY`, which limits concurrent source provider requests,
  default `12`, with the benchmarks behind the default, and
  `PROVIDER_TIMEOUT`, which aborts a source request that does not answer,
  default 30 seconds.
- [Sources and signers](environment/sources-and-signers.md) notes that
  provider requests share the `PROVIDER_CONCURRENCY` limit.
- [Locales](workspace/locales.md) notes that nested locale composition
  leaves the `locale` param of the request unchanged.
- [Entry types](workspace/location/entry-types.md) documents
  `suffix_date` of the `image` and `images` entries, which appends the upload
  time to the `public_id` of an uploaded image unless it is `false`.
- [Release builds](deployment/release-builds.md) notes that the root
  `turbo.json` hashes the variables which change test results, eg.
  `CLOUDINARY_URL`, so a cached run without the live tests is not replayed.
- [Templates](workspace/templates.md): `include_props` and `exclude_props`
  on a layer or locale apply to its templates again, as before v4.24.0,
  including the nested templates in a template's `templates` array.
  They never remove the `role` or `roles` of a template
  ([roles](workspace/roles.md)), `include_props` keeps a template's
  `templates` array without listing it, and they do not filter the role
  objects in the layer's own `roles`.
  An infoj entry with `template: true` no longer fails the layer
  composition.
- The knowledge check validates the whole-workspace fixtures of the XYZ API
  tests, and generalises `tables`, `geoms`, `labels`, `hovers` and
  `svgTemplates` entries in its reports (#3157). A `null` role entry passes
  the schemas, since composition treats it as a gate.
- [Layer drawing](workspace/layer/draw.md) documents `defaults` and
  `default_fields`, which also limit what `location_new` accepts;
  [location editing](workspace/location/editing.md) documents
  `layer.csv_upload`.
- [Templates](workspace/templates.md) documents inline query templates.
- Keys read by the code without a concept are documented (#3157):
  [themes](workspace/layer/style/themes.md) `theme.filterOnly` and the legend
  category toggle, [theme categories](workspace/layer/style/theme-categories.md)
  `categories[].keys`, [roles](workspace/roles.md) `layer.role`,
  [templates](workspace/templates.md) inline template objects in
  `layer.template` and `layer.templates[]`, the layer
  [gazetteer](workspace/locale/gazetteer.md), and `hideHelp` for
  [drawing](workspace/layer/draw.md) and [editing](workspace/location/editing.md).
- [Layer formats](workspace/layer/formats.md) cites the layer decorator,
  which skips a layer with an unregistered format.
- The checker fails on an unknown `x-xyz-keys` field. An unquoted comma in a
  flow mapping had cut 15 descriptions short, eg. of `style.icon` and
  `entry.min`; they are quoted ([authoring](workflows/authoring.md),
  [checks](workflows/checks.md)).
- Twelve `x-xyz-keys` descriptions lost their text after an unquoted comma,
  in [filter entries](workspace/layer/filter-entries.md),
  [icons](workspace/layer/style/icons.md),
  [tile formats](workspace/layer/tile-formats.md),
  [entry types](workspace/location/entry-types.md) and
  [templates](workspace/templates.md). They are quoted and the workspace
  schemas regenerated. The check fails on an unknown entry field, and the
  [authoring workflow](workflows/authoring.md) says to quote a description
  with a comma.
- [Location editing](workspace/location/editing.md) notes when a `range`
  entry shows the slider: for a value within `min` and `max`, inclusive, or
  a `default`. An entry without a value shows the number input. Notes the
  default `step`, and removes the pitfall on `entry.step`, which is fixed.
- [Entry types](workspace/location/entry-types.md): `entry.step` also sets
  the edit step unless `edit.step` is set.

## 2026-12-03

- [Location editing](workspace/location/editing.md) adds a section about the
  save lock. The location view is locked while a save, query button,
  cloudinary upload or blocking geometry `api()` is pending, and renders keep
  the lock. A value set during a save stays unsaved and saveable. Plugins use
  `location.lock()` instead of the `disabled` class.
- [Entry filters](workspace/layer/filter-entries.md): `in` and `ni` distinct
  values respect `layer.filter.viewport` and are queried again on card
  creation or dropdown and searchbox focus when the other filters, the
  viewport or the table changed. The distinct and min max queries send the
  zoom level geom and the client srid, so an MVT layer without a workspace
  srid can filter by the viewport.
- [Location editing](workspace/location/editing.md) notes that saving keeps an
  interaction started while the update is pending, and that a finished
  highlight, modify, draw or zoom interaction only removes its own listeners
  and layers. A new interaction also finishes an interaction started by the
  callback of the finished interaction (#3179).
- [Plugin authoring](plugins/authoring.md) adds a pitfall: a plugin with its
  own interaction starts it with `mapview.interactions.finish()` (#3179).
  [Locale plugins](workspace/locale/plugins.md) links the pitfall.
- `pnpm knowledge:changed` leaves out a file whose every changed line only
  replaces the release version of the root `package.json`, as
  `pnpm bump:patch` writes it, so a release pull request passes without the
  `knowledge-unaffected` label; see [knowledge checks](workflows/checks.md).

## 2026-12-02

- [Authentication](security/authentication.md) notes that a `lookup` login
  through `redirect.js`, as SAML and custom providers make, appends to the
  user's `access_log` again, refused logins included.

## 2026-11-30

- [Authentication](security/authentication.md) adds a revocation section:
  issued cookies and tokens stay valid until they expire, and rotating
  `SECRET` revokes all of them. API keys are checked against the ACL when
  sent as a `token` param. A pitfall warns against deploying the `apps/auth`
  template unchanged. [User accounts](security/accounts.md) and
  [security practices](security/practices.md) link the revocation section;
  practices warn that `token` params end up in logs.
- [Session token claims](environment/jwt-claims.md) apply to the user cookie;
  tokens and API keys do not carry them, and XYZ does not check them.

## 2026-11-27

- [Access control](environment/access-control.md) documents
  `LOCATION_WRITES=legacy` and the layer config which authorizes location
  writes since v5.1.0.
- [Logging](environment/logging.md) documents the `sql` and `sql_variables`
  keys and that the PostgreSQL logger is legacy.

## 2026-11-26

- [SAML](environment/saml.md) follows v5.0.10: the clock skew defaults to
  `60000` and cannot disable the assertion checks, certificates are read and
  shipped from `apps/saml`, the configuration is checked on startup, logout
  verifies the cookie and answers IdP LogoutRequests, and cookie renewal keeps
  every NameID claim. [Deploy to Vercel](deployment/vercel.md) lists the SAML
  certificate paths and [access control](environment/access-control.md) notes
  the ACL pool error listener.
- Optional keys accept `null` in both workspace schemas, as XYZ treats it as
  unset; required keys and layers or locales of a map do not. The checker
  validates the combined example workspace, unfiltered twins included.
- [Authoring](workflows/authoring.md), [about](about.md),
  [templates](workspace/templates.md) and [knowledge checks](workflows/checks.md)
  state that the schemas check a workspace before template composition, that
  `formats` and `requires` are advisory, and that the examples are API smoke
  tests.
- The [portal](decisions/documentation-publishing.md) is deployed by the
  release workflow from the release tag, and manual runs resolve their ref to
  a commit. The knowledge check builds the portal on pull requests.
- `pnpm knowledge:changed` compares the concepts at the merge base with the
  branch, and fails when deleting a concept or its `resource` leaves an
  existing module without a concept; see [knowledge checks](workflows/checks.md).

## 2026-11-25

- [Plugin authoring](plugins/authoring.md) and [dataviews](workspace/dataviews.md)
  link the public GEOLYTIX/mapp plugins directory.
- Added [fine-grained authorization](security/fine-grained-authorization.md):
  the workspace as the single place which decides, through roles and template
  scopes, what each user may see and do across all data sources.
- [Monorepo](architecture/monorepo.md) describes which package owns which
  runtime, optional and development dependencies; the root README no longer
  lists them.
- Recorded the [agent baseline](workflows/agent-baseline.md): seven tasks run
  on `minor` without the bundle, with their prompts and outputs.
- Wiki `sources` link the snapshot revision of each page, since the page URLs
  now show the generated stubs.
- Documented the remaining keys used in the test workspaces: drawing button
  `label`s, `icon_scaling.icon` and `clusterScale`, and `multi_filter.target`.
  `style.label.declutter` is read by no code, and `entry.draw.geometry` names
  no drawing method, so the geometry entry's draw loop skips it. Both were
  removed from the test workspaces; the scratch locale lost its whole
  `entry.draw` object, which the geometry entry does read.
- The checker fails on malformed `x-xyz-variables`, `requires` keys without
  an owner and unknown layer `formats`, and checks the workspace schema when
  other checks fail. The rules moved to [knowledge checks](workflows/checks.md).
- `x-xyz-keys` entries take `description`, `enum` and `deprecated`, generated
  into the workspace schema. `layer.format` lists the registry formats.
- `pnpm knowledge:changed` fails a pull request which changes a concept's
  `resource` without the concept; the `knowledge-unaffected` label turns it
  into a warning. `review-pr` compares the concept and code diffs.
- Added the [actor convention](decisions/actor-convention.md): `verified` is a
  maintainer's content review, and `status: stable` requires one.
- Reviewed the pull requests merged into `minor` since the bundle started
  against their concepts. Only #3084 changed documented behaviour:
  `locale.layer_order` sorts unlisted layers to the end, drawn on top. The
  tests added by #3087, #3126, #3127, #3128, #3136, #3146, #3147, #3079,
  #3082, #3069 and #3129, and the mapview draw, modify and snap interactions,
  are linked from the concepts they cover.
- `x-xyz-keys` entries take `pattern`, `minimum`, `maximum`, `required` and
  `open`. `pnpm knowledge:schema` also generates
  [workspace.strict.schema.json](workspace/workspace.strict.schema.json), the
  contract for generated workspaces: documented objects are closed and
  required keys enforced, except in objects which merge a template. Concept
  examples are checked against it.
- Compared the concepts with a hand-written workspace schema for XYZ v4.23.4
  and added the keys and constraints v5 code confirms: format requirements
  (`srid`, `qID`, `table`, `URI`, `apiKey`), theme and icon types, entry and
  filter types, filter panel options, icon keys, style panel keys, opacity
  and coordinate ranges, MVT's string `srid`, and the locale plugin options.
  Its deployment rules, such as hex colours and required breaks, were left
  out. New concepts: [tile formats](workspace/layer/tile-formats.md),
  [layer features](workspace/layer/features.md),
  [entry filters](workspace/layer/filter-entries.md),
  [icons](workspace/layer/style/icons.md),
  [theme categories](workspace/layer/style/theme-categories.md) and
  [plugin options](workspace/locale/plugin-options.md).
- Keys which select a method from a registry plugins extend (`layer.format`,
  `layer.featureFormat`, theme, icon, entry and filter types, theme
  `distribution`) list their core values as `examples`, not `enum`, so
  workspaces with plugin values pass the schemas. Added
  [extending and overriding MAPP](plugins/extension-points.md): the registries,
  replacing and wrapping methods, and when an assignment takes effect.
- The zoom scaling pitfall links #3154.
- The [actor convention](decisions/actor-convention.md) records no `process:`
  events: `verified` is maintainer review only, and
  `process:knowledge-examples` is reserved for the example runs.
- The databases, JWT claims and agent baseline concepts link the issues
  opened for their gaps: #3155, #3156 and the generation pilot #3157.
- Removed the comparisons with the retired Wiki from the concepts ("the Wiki
  said …", "Corrections to the Wiki" sections); concepts state what the code
  does now. The Wiki revisions stay in `sources` as provenance.
- Reordered [architecture](architecture/index.md): monorepo, the XYZ API,
  MAPP with the npm package nested under it, then MAPP.UI. The MAPP concept
  covers MAPP only. Indented index items nest in the portal sidebar.
- Moved the plugin guides into a [plugins](plugins/index.md) section:
  [authoring](plugins/authoring.md) (formerly MAPP plugins) and
  [extension points](plugins/extension-points.md) (formerly extending and
  overriding MAPP). The Wiki Plugins stub links the new page.

## 2026-11-24

- The VitePress knowledge portal is the published documentation, deployed to
  GitHub Pages by `deploy-docs.yml` on release and manually with a ref. It
  replaces the JSDoc API reference site; `clean-jsdoc-theme`, the JSDoc
  configurations, `pnpm generate-docs` and the `/docs` route are removed.
  JSDoc comments stay in the source.
- `pnpm knowledge:wiki` reduces the Wiki to stubs: Home, an Open Knowledge
  Format page from [about this bundle](about.md), and a stub per former page
  from the [migration inventory](workflows/wiki-migration.md).
- Replaced the Wiki publishing decision with
  [documentation publishing](decisions/documentation-publishing.md).

## 2026-11-20

- Added a VitePress portal prototype which renders the bundle, for comparison
  with the generated Wiki: `pnpm knowledge:site:dev` and
  `pnpm knowledge:site:build`. Its configuration lives in
  `utils/knowledge/site/`, outside the bundle.

## 2026-11-19

- Migrated the remaining Wiki pages and root documents: security (practices,
  accounts, authentication, authorization), every remaining environment
  variable, deployment (local development, Codespaces, Vercel, Neon, Node
  hosts, release builds, npm publishing), architecture (XYZ API, MAPP.UI,
  monorepo, the npm package), development guides, views, plugins and
  terminology. SETUP.md and DEPLOYMENT.md are pointers to the bundle.
- Environment variables read in code without a concept now fail the check.
- Generated a JSON Schema of workspaces from `x-xyz-keys`, linked by the new
  `ref` field and a `theme` root. The check fails on an outdated schema and on
  examples with wrong types or undocumented keys, and warns on undocumented
  keys in the test workspaces. Added the layer drawing concept and the keys
  the test workspaces showed missing.
- Added the workspace frame and locale key groups: workspace and locales
  (rewritten from the locales sample), templates, roles, locale view,
  gazetteer and locale plugins. Corrected Wiki claims: role objects merge on
  the server and a role filter must set `filter.default`, negated roles are
  not evaluated, and array merging replaces or appends whole arrays.
- Examples may define named `locales`, merged into their `locale` as the XYZ
  API does; the example test also runs gazetteer searches.
- Added the dataviews concept: layer and location dataviews, the core Json
  renderer, the tabulator and chartjs plugins, query params flags, map change
  reloads and toolbars. The example test runs each layer dataview query.
- Added the location key groups: infoj, entry display, entry types and
  editing. The example test also opens a location of each layer with infoj,
  which runs its fields and fieldfx against the devdb.
- Added the layer style key groups: feature styles and icons, themes, and
  labels and hovers. Format-specific style keys moved to the formats concept.
  Corrected the data source concept: `params.fields` is generated, extra
  columns go in `params.default_fields`.
- Added the layer core key groups: display and view (including `viewConfig`),
  data source (tables, zoom ranges, params), formats and cluster. Corrected
  Wiki claims: `mvt_cache` is disabled, `panelOrder` moved to `viewConfig`,
  and `tiles` always needs `URI`.
- Added the bundle overview: OKF, the bundle layout, and developing and
  creating workspaces through agents.
- Workspace concepts own their keys in `x-xyz-keys` and end with an executable
  JSON example. Added the layer filter and filter expression concepts as the
  first key groups.
- The checker validates `x-xyz-keys`, fails on a key owned twice and on
  examples which are not JSON, and warns on oversized concepts, Workspace Key
  concepts without an example and Feature concepts missing their headings.
  `pnpm knowledge:find` looks concepts up by key, variable, module or word.
- Recorded the release scope: the whole migration ships in one PR with v5.1;
  content details are patched after the release.
- Recorded the first Wiki generation: archive the hand-written Wiki, generate
  from the PR branch for review, and remove the archive before merge.

## 2026-11-18

- Moved the bundle to OKF v0.3: root `title` and `description`, extension keys
  renamed to `x-xyz-variables` and `x-xyz-revision`, and the checker accepts
  only `okf_version: "0.3"`. It also checks the v0.3 path fields and warns on
  `stale_after` values which are not RFC 3339.
- Added Server and Databases environment concepts; environment concepts are
  grouped by feature rather than one per variable.
- Recorded the Wiki publishing decision: generated on release, and manually
  between releases to publish corrections.

## 2026-11-17

- Added TRUSTED_RETURN_HOSTS, session token claim and telemetry environment concepts.
- The checker warns on undocumented environment variables and on concepts missing
  from their directory index, fails on unprefixed path-like resources and on a
  root index without okf_version, and its tests run on Vitest.
- Removed the undocumented `configuration` metadata from the locales concept.

## 2026-11-16

- Established the OKF v0.2 bundle, authoring rules and local validation.
- Adapted selected content from three Wiki pages against the current minor branch.
- Added agent navigation and source links; content remains draft for review.
