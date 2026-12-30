/**
Generate JSON Schemas for workspaces from the x-xyz-keys of the knowledge
concepts, and validate workspaces against them.

The open schema checks the types and values of documented keys and allows
unknown keys, which the knowledge check reports as undocumented; it describes
the documented keys, not everything the XYZ API accepts. The strict schema is
the contract for generated workspaces: documented objects are closed with
unevaluatedProperties, and required keys are enforced with if/then.

An object stays open in both schemas, annotated x-xyz-open, when its key is
marked open or no concept documents its keys, eg. options passed on to a
library; the check does not report the keys of an open object.

Requirements describe the composed object, so they are skipped for a layer
or locale with a template or templates key, and for the layers of a locale whose
locale.layer, its own or the workspace.locale's, may supply them. Values
which are merged into other objects, eg. locale.layer and roles entries,
reference a partial definition without the requirements. Neither schema
resolves templates or merges; validating the composed workspace is a
follow-up. Optional keys accept null, which XYZ treats as unset because a
merge copies it over a template value; keys which are always required and
object or array map entries, eg. a layer of a locale, do not. A key which is
required only under a condition, or with alternatives, accepts null where
the requirement does not apply. A null key does not meet a
requirement, eg. features: null is not an alternative to a layer table.

Both use only type, enum, pattern, minimum, maximum, properties, items,
additionalProperties, unevaluatedProperties, required, $ref, anyOf, allOf and
if/then, so any JSON Schema 2020-12 validator can use them. validateWorkspace
validates with Ajv and translates its errors into readable messages; a walk
along the schema reports the keys no concept documents.

  node utils/knowledge/schema.mjs   # writes both schemas to knowledge/workspace
*/
import {
  existsSync,
  readdirSync,
  readFileSync,
  realpathSync,
  writeFileSync,
} from 'node:fs';
import { relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ajvValidator } from './ajv.mjs';
import {
  KEY_ROOTS,
  KEYS,
  keyEntries,
  keyName,
  requiredRule,
} from './concepts.mjs';
import { markdownFiles } from './files.mjs';
import { splitDocument } from './validate.mjs';

/** The generated schemas, assets of the knowledge bundle. */
export const SCHEMA_PATH = 'knowledge/workspace/workspace.schema.json';
export const STRICT_SCHEMA_PATH =
  'knowledge/workspace/workspace.strict.schema.json';

/**
Keys which merge a template into their object and exempt it from
requirements. Other template keys, eg. entry.template, which takes a field
expression from a query template, and layer.params.template, which names a
query, merge nothing.
*/
const MERGE_KEYS = [
  'layer.template',
  'layer.templates',
  'locale.template',
  'locale.templates',
];

/** The roots of MERGE_KEYS, whose definitions a merging object references. */
const MERGE_ROOTS = new Set(MERGE_KEYS.map((key) => key.split('.')[0]));

/**
Keys whose value is merged with other objects before XYZ uses it, so it may
be partial: locale.layer under each layer, a layer over its locale.layer,
and a roles entry over its object. In the strict schema they reference the
partial definition of their root, which has no requirements of its own.
*/
const PARTIAL_KEYS = [
  'locale.layer',
  'locale.layers.*',
  'layer.roles.*',
  'locale.roles.*',
  'entry.roles.*',
];

/**
Keys which an object does not take from the root its selector refers to, see
typedKeys. Composition reads them by the place of the object: the role objects
of an entry merge into the entry, an entry is not gated by a role string as a
layer is, and an entry merges no template.
*/
const OWN_KEYS = new Set([
  'exclude_props',
  'include_props',
  'role',
  'roles',
  'template',
  'templates',
]);

/**
Keys which an object of one type documents in place of the root its selector
refers to, by root and referenced root, see typedKeys. Unlike OWN_KEYS, only
that type takes them: a layer entry reads featureSet or featureLookup true as
the entry data, while a layer reads only an array.
*/
const TYPED_KEYS = {
  entry: { layer: ['featureLookup', 'featureSet'] },
};

/** The name of the partial definition of a root. */
const partialDef = (name) => `${name}-partial`;

/** Properties which must be absent: the keys which may supply a locale.layer. */
const noLayerDefaults = () =>
  Object.fromEntries(
    ['layer', 'template', 'templates'].map((name) => [name, false]),
  );

const list = (value) =>
  value === undefined ? [] : Array.isArray(value) ? value : [value];

/**
Every valid x-xyz-keys entry with the concept which owns it. A concept which
does not parse, and a malformed entry, are skipped; knowledge:check reports
them, so one malformed concept does not stop the schema checks of the others.

@param {string} root The folder of the knowledge bundle.
@param {string} [base] The folder the concept paths are relative to; root by
default. A plugin bundle is labelled relative to the xyz checkout, eg.
../plugins/v5.0.0/knowledge/my_plugin.md.
@returns {Array<Object>} The x-xyz-keys entries with their concept.
*/
export function collectKeys(root, base = root) {
  const keys = [];
  for (const file of markdownFiles(resolve(root, 'knowledge'))) {
    let metadata;
    try {
      metadata = splitDocument(readFileSync(file, 'utf8')).metadata;
    } catch {
      continue;
    }
    const concept = relative(base, file).split(sep).join('/');
    for (const entry of keyEntries(metadata, () => {}))
      keys.push({ ...entry, concept });
  }
  return keys;
}

const newNode = () => ({ children: {} });

/** Split a key path into its root and segments, eg. categories[] into categories and []. */
function segments(key) {
  return key
    .split('.')
    .flatMap((part) =>
      part.endsWith('[]') ? [part.slice(0, -2), '[]'] : [part],
    );
}

/** Build a tree of nodes per root from the key paths. */
function keyTree(keys) {
  const roots = Object.fromEntries(KEY_ROOTS.map((root) => [root, newNode()]));
  for (const entry of keys) {
    const [root, ...parts] = segments(entry.key);
    let node = roots[root];
    for (const part of parts) {
      if (part === '*') node = node.map ??= newNode();
      else if (part === '[]') node = node.items ??= newNode();
      else node = node.children[part] ??= newNode();
    }
    node.entry = entry;
  }
  return roots;
}

const typeSchema = (type, ref) => {
  if (ref && type === 'object') return { $ref: `#/$defs/${ref}` };
  if (ref && type === 'array')
    return { type: 'array', items: { $ref: `#/$defs/${ref}` } };
  return { type };
};

/** Annotations which tell agents where a key is documented, and value constraints. */
function annotations(entry) {
  if (!entry) return {};
  const result = { 'x-xyz-concept': entry.concept };
  if (entry.description) result.description = entry.description;
  if (entry.enum) result.enum = entry.enum;
  if (entry.examples) result.examples = entry.examples;
  for (const field of ['pattern', 'minimum', 'maximum'])
    if (entry[field] !== undefined) result[field] = entry[field];
  if (entry.deprecated) result.deprecated = true;
  if (typeof entry.deprecated === 'string')
    result['x-xyz-deprecated'] = entry.deprecated;
  if (entry.default !== undefined) result.default = entry.default;
  if (entry.formats) result['x-xyz-formats'] = list(entry.formats);
  if (entry.requires) result['x-xyz-requires'] = list(entry.requires);
  if (entry.required) result['x-xyz-required'] = entry.required;
  if (entry.open) result['x-xyz-open'] = true;
  return result;
}

/**
A key which is present and not null. JSON Schema required counts a null
value as present, but XYZ treats it as unset, eg. an optional alternative
such as features: null does not meet the table requirement of a layer.
*/
const presentKey = (name) => ({
  required: [name],
  properties: { [name]: { not: { type: 'null' } } },
});

/**
The if/then rules of the required children of an object node. The condition
names the sibling values of `when`, the siblings of `with` which are present
and not null, and excludes objects which merge a template.
*/
function requiredRules(node) {
  const exempt = Object.keys(node.children).filter((name) =>
    MERGE_KEYS.includes(node.children[name].entry?.key),
  );
  const rules = [];
  for (const [name, child] of Object.entries(node.children).sort()) {
    const rule = child.entry && requiredRule(child.entry);
    if (!rule) continue;
    const properties = Object.fromEntries([
      ...Object.entries(rule.when).map(([key, values]) => [
        keyName(key),
        { enum: list(values) },
      ]),
      ...rule.with.map((key) => [keyName(key), { not: { type: 'null' } }]),
      ...exempt.map((key) => [key, false]),
    ]);
    const condition = { properties };
    const conditions = [...Object.keys(rule.when), ...rule.with];
    if (conditions.length) condition.required = conditions.map(keyName);
    const names = [name, ...rule.or.map(keyName)];
    const then =
      names.length === 1
        ? presentKey(names[0])
        : { anyOf: names.map(presentKey) };
    rules.push({ if: condition, then });
  }
  return rules;
}

const SCALARS = new Set(['string', 'number', 'integer', 'boolean']);

/**
An optional key accepts null as unset, unless the code fails on null. A key
which is always required does not; a key which a condition or alternative
requires does, since the then of its rule only counts a value which is not
null, eg. features: null on a layer without featureLocation.
*/
function nullableKey(node) {
  if (node.entry?.nullable === false) return false;
  const rule = requiredRule(node.entry ?? {});
  return (
    !rule ||
    Object.keys(rule.when).length > 0 ||
    rule.with.length > 0 ||
    rule.or.length > 0
  );
}

/**
A map entry with scalar values, eg. a zoom table, or a role which may be a
flag, accepts null; composition treats a null role as a gate like true.
Entries which are only objects, eg. the layers of a locale, and entries with
nullable: false, which the code fails on, do not.
*/
const nullableEntry = (node) =>
  node.entry?.nullable !== false &&
  list(node.entry?.type).some((type) => SCALARS.has(type));

/** The structural part of a node: properties, named entries and items. */
function structure(node, { strict, partials }) {
  const options = { strict, partials };
  const result = {};
  const names = Object.keys(node.children).sort();
  if (names.length)
    result.properties = Object.fromEntries(
      names.map((name) => [
        name,
        nodeSchema(node.children[name], {
          ...options,
          nullable: nullableKey(node.children[name]),
        }),
      ]),
    );
  if (node.map)
    result.additionalProperties = nodeSchema(node.map, {
      ...options,
      nullable: nullableEntry(node.map),
    });
  if (node.items) result.items = nodeSchema(node.items, options);
  return result;
}

/** Add the strict rules to an object branch: requirements and closure. */
function strictRules(branch, node, options) {
  const rules = options.partial ? [] : requiredRules(node);
  if (rules.length) branch.allOf = rules;
  const documented = branch.properties || branch.$ref;
  // A definition is closed where it is referenced, so that sibling
  // properties of the reference stay evaluated.
  if (documented && !node.entry?.open && !options.definition)
    branch.unevaluatedProperties = false;
}

function nodeSchema(node, options = {}) {
  const types = list(node.entry?.type);
  const ref =
    node.entry?.ref &&
    options.partials?.has(node.entry.ref) &&
    PARTIAL_KEYS.includes(node.entry.key)
      ? partialDef(node.entry.ref)
      : node.entry?.ref;
  const inner = structure(node, options);
  if (!types.length) types.push(node.items ? 'array' : 'object');
  // No concept documents the keys of the object, eg. library options.
  const opaque =
    types.includes('object') &&
    !ref &&
    !Object.keys(node.children).length &&
    !node.map;
  const branches = types.map((type) => {
    const branch = typeSchema(type, ref);
    if (type === 'object')
      Object.assign(
        branch,
        inner.properties && { properties: inner.properties },
      );
    if (type === 'object' && inner.additionalProperties)
      branch.additionalProperties = inner.additionalProperties;
    if (type === 'object' && options.strict) strictRules(branch, node, options);
    if (type === 'array' && inner.items) branch.items = inner.items;
    if (type === 'array' && ref && options.strict && !node.entry?.open)
      branch.items.unevaluatedProperties = false;
    return branch;
  });
  // A repeatable key, eg. style.icon, is also an array of its object form.
  // The key's openness is annotated beside its branches, so the items carry
  // their own.
  if (node.entry?.repeatable) {
    const items = structuredClone(branches[types.indexOf('object')]);
    if (node.entry.open || opaque) items['x-xyz-open'] = true;
    branches[types.indexOf('array')].items = items;
  }
  const schema = branches.length === 1 ? branches[0] : { anyOf: branches };
  const result = {
    ...(options.nullable ? allowNull(schema) : schema),
    ...annotations(node.entry),
  };
  if (opaque) result['x-xyz-open'] = true;
  if (options.nullable && result.enum) result.enum = [...result.enum, null];
  return result;
}

/** A schema which also accepts null; a reference becomes a branch of anyOf. */
function allowNull(schema) {
  if (schema.anyOf) return { anyOf: [...schema.anyOf, { type: 'null' }] };
  if (schema.$ref) return { anyOf: [schema, { type: 'null' }] };
  return { ...schema, type: [schema.type, 'null'] };
}

const SCHEMA_URL = 'https://github.com/GEOLYTIX/xyz/blob/main/';

/**
The keys of the bundle in root, then the keys of each further bundle, eg. a
plugin bundle, which the bundles before it do not document. A further bundle
adds keys; it does not change a key of the core.
*/
function bundleKeys(root, bundles) {
  const keys = collectKeys(root);
  const owned = new Set(keys.map(({ key }) => key));
  for (const bundle of bundles)
    for (const entry of collectKeys(bundle, root)) {
      if (owned.has(entry.key)) continue;
      owned.add(entry.key);
      keys.push(entry);
    }
  return keys;
}

/**
@function buildSchema

@description
The JSON Schema of a workspace generated from the concepts; strict closes
documented objects and enforces required keys.

@param {string} root The folder of the knowledge bundle, eg. the xyz checkout.
@param {Object} [options]
@property {boolean} [options.strict] Close documented objects and enforce required keys.
@property {Array<string>} [options.bundles] Folders of further bundles, each
with a knowledge folder, eg. a plugin version folder; their keys are added to
the keys of root which they do not repeat.
@returns {Object} The JSON Schema.
*/
export function buildSchema(root, { strict = false, bundles = [] } = {}) {
  const roots = keyTree(bundleKeys(root, bundles));
  const names = KEY_ROOTS.filter((name) => name !== 'workspace');
  // Only a root with requirements of its own needs a partial definition.
  const partials = new Set(
    strict ? names.filter((name) => requiredRules(roots[name]).length) : [],
  );
  const options = { strict, partials, definition: true };
  const $defs = {};
  for (const name of names) {
    if (!partials.has(name)) {
      $defs[name] = nodeSchema(roots[name], options);
      continue;
    }
    // The definition adds its requirements to the partial one.
    $defs[partialDef(name)] = {
      ...nodeSchema(roots[name], { ...options, partial: true }),
      description: `The keys of a ${name} without its requirements, for a value which is merged with others.`,
    };
    $defs[name] = {
      $ref: `#/$defs/${partialDef(name)}`,
      allOf: requiredRules(roots[name]),
    };
  }
  for (const name of names) typedKeys(name, roots[name], $defs, partials);
  const workspace = nodeSchema(roots.workspace, { strict, partials });
  if (partials.has('layer')) {
    $defs['locale-layers'] = localeLayers();
    workspace.allOf = [...(workspace.allOf ?? []), workspaceLayers()];
  }
  return {
    $schema: 'https://json-schema.org/draft/2020-12/schema',
    $id: `${SCHEMA_URL}${strict ? STRICT_SCHEMA_PATH : SCHEMA_PATH}`,
    title: strict ? 'XYZ workspace (strict)' : 'XYZ workspace',
    description: strict
      ? 'Generated from the x-xyz-keys of the knowledge concepts by pnpm knowledge:schema, for generating workspaces. Documented objects are closed and required keys are enforced; a layer or locale with a template or templates key is exempt from requirements. x-xyz-requires and x-xyz-formats are advisory annotations.'
      : 'Generated from the x-xyz-keys of the knowledge concepts by pnpm knowledge:schema. Unknown keys are allowed but undocumented.',
    ...workspace,
    $defs,
  };
}

/**
@function typedKeys

@description
An object whose selector key has refs also has the keys of another root for
some of its values, eg. an entry of type layer those of a layer. Where both
roots document a key, the definition of the other root applies, since the
object becomes one, eg. the filter of a layer entry is a layer filter. The
shared keys move from the properties of the root into the last else of an
if/then/else chain, so the two definitions never both apply. The requirements
of the other root are not added: a layer entry takes the keys it lacks from
the locale layer.

@param {string} root The name of the root, eg. entry.
@param {Object} node The key tree of the root.
@param {Object} $defs The definitions, which are modified.
@param {Set} partials The roots with a partial definition.
*/
function typedKeys(root, node, $defs, partials) {
  const keysDef = (name) => $defs[partials.has(name) ? partialDef(name) : name];
  for (const [selector, { entry }] of Object.entries(node.children)) {
    if (!entry?.refs) continue;
    const def = keysDef(root);
    def.properties ??= {};
    const refs = [...new Set(Object.values(entry.refs))];
    // The keys of the root which only one type takes, see TYPED_KEYS.
    const typed = Object.fromEntries(
      refs.map((ref) => [
        ref,
        Object.fromEntries(
          (TYPED_KEYS[root]?.[ref] ?? [])
            .filter((key) => Object.hasOwn(def.properties, key))
            .map((key) => [key, def.properties[key]]),
        ),
      ]),
    );
    for (const keys of Object.values(typed))
      for (const key of Object.keys(keys)) delete def.properties[key];
    // Keys are referenced, not copied, to keep the committed schemas small.
    const references = (name, keys) =>
      Object.fromEntries(
        keys.map((key) => [key, { $ref: `#/$defs/${name}/properties/${key}` }]),
      );
    const taken = Object.fromEntries(
      refs.map((ref) => {
        const name = partials.has(ref) ? partialDef(ref) : ref;
        // A root without named keys, eg. a map, adds none; see checkRefs.
        const keys = Object.keys($defs[name].properties ?? {}).filter(
          (key) =>
            key !== selector &&
            !OWN_KEYS.has(key) &&
            !Object.hasOwn(typed[ref], key),
        );
        return [ref, references(name, keys)];
      }),
    );
    const shared = Object.fromEntries(
      Object.entries(def.properties).filter(([key]) =>
        refs.some((ref) => Object.hasOwn(taken[ref], key)),
      ),
    );
    for (const key of Object.keys(shared)) delete def.properties[key];
    const sharedDef = `${root}-shared`;
    $defs[sharedDef] = {
      description: `The keys of a ${root} which it shares with ${refs.join(' or ')}, for a ${root} whose ${selector} is neither.`,
      properties: shared,
    };
    let chain = { $ref: `#/$defs/${sharedDef}` };
    for (const ref of refs.reverse()) {
      const name = `${root}-${ref}`;
      $defs[name] = {
        description: `The keys of a ${ref}, and those it shares with a ${root}, for a ${root} whose ${selector} is a ${ref}.`,
        properties: {
          ...references(sharedDef, Object.keys(shared)),
          ...taken[ref],
          ...typed[ref],
        },
      };
      const values = Object.keys(entry.refs).filter(
        (value) => entry.refs[value] === ref,
      );
      chain = {
        if: {
          properties: { [selector]: { enum: values } },
          required: [selector],
        },
        then: { $ref: `#/$defs/${name}` },
        else: chain,
      };
    }
    def.allOf = [...(def.allOf ?? []), chain];
  }
}

/** The properties which the typedKeys chain of a definition adds for a value. */
function typedProperties(def, value, defs) {
  let rule = def.allOf?.find((option) => option.else);
  if (!rule) return {};
  while (rule.if) {
    const [selector, { enum: values }] = Object.entries(rule.if.properties)[0];
    if (values.includes(value?.[selector]))
      return defs[rule.then.$ref.split('/').pop()].properties;
    rule = rule.else;
  }
  return defs[rule.$ref.split('/').pop()].properties;
}

/**
The requirements of the layers of a locale without a locale.layer or
template which may supply their keys; its layers reference the partial
layer otherwise.
*/
const localeLayers = () => ({
  description:
    'Applies the layer requirements to the layers of a locale without a locale.layer, template or templates.',
  allOf: [
    {
      if: { properties: noLayerDefaults() },
      then: {
        properties: {
          layers: { additionalProperties: { $ref: '#/$defs/layer' } },
        },
      },
    },
  ],
});

/**
Every locale is merged into workspace.locale, so its locale.layer is the
default for the layers of every locale.
*/
const workspaceLayers = () => ({
  if: { properties: { locale: { properties: noLayerDefaults() } } },
  then: {
    properties: {
      locale: { $ref: '#/$defs/locale-layers' },
      locales: { additionalProperties: { $ref: '#/$defs/locale-layers' } },
    },
  },
});

const jsonType = (value) =>
  value === null
    ? 'null'
    : Array.isArray(value)
      ? 'array'
      : Number.isInteger(value)
        ? 'integer'
        : typeof value;

const typeMatches = (types, value) =>
  list(types).some(
    (type) =>
      type === jsonType(value) ||
      (type === 'number' && jsonType(value) === 'integer'),
  );

/** Describe the when and with conditions of a requirement for an error message. */
const conditionText = (condition) =>
  (condition.required ?? [])
    .map((name) => {
      const { enum: values } = condition.properties[name];
      return values
        ? `${name} is ${values.map((v) => JSON.stringify(v)).join(' or ')}`
        : `${name} is set`;
    })
    .join(' and ');

/** The expected types of an error message; null is implied for optional keys. */
const typeNames = (types) =>
  list(types)
    .filter((type) => type !== 'null')
    .join(' or ');

/** Whether the then of a rule names required keys, rather than a schema. */
const requirement = (rule) => rule.then.required || rule.then.anyOf;

/** The keys of a requirement, any of which meets it. */
const requiredNames = (rule) =>
  (rule.then.anyOf ?? [rule.then]).flatMap((option) => option.required);

/** A key as a JSON Pointer segment, as Ajv reports instance paths. */
const pointerSegment = (key) => key.replace(/~/g, '~0').replace(/\//g, '~1');

/**
Every node of a value by its JSON Pointer, with its readable path, eg.
locale.layers.a.infoj[0], the keys of the path with [] for an array item, its
position in document order and the pointer of its parent.
*/
function instanceNodes(value, label) {
  const nodes = new Map();
  const visit = (node, pointer, path, keys, parent) => {
    nodes.set(pointer, { node, path, keys, index: nodes.size, parent });
    // By index, so that a hole in an array, which Ajv reports, has a node.
    if (Array.isArray(node))
      for (let index = 0; index < node.length; index++)
        visit(
          node[index],
          `${pointer}/${index}`,
          `${path}[${index}]`,
          [...keys, '[]'],
          pointer,
        );
    else if (jsonType(node) === 'object')
      for (const [key, child] of Object.entries(node))
        visit(
          child,
          `${pointer}/${pointerSegment(key)}`,
          path ? `${path}.${key}` : key,
          [...keys, key],
          pointer,
        );
  };
  visit(value, '', label, label ? [label] : [], undefined);
  return nodes;
}

/**
Whether an ancestor of a node merges a template, eg. a locale with a
template key, which may supply what the node requires. The pointers of the
merging layers and locales are collected by the walk; the workspace's own
templates are its registry and an entry's template names a query, so
neither is a merge.
*/
function belowTemplate(nodes, pointer, merging) {
  for (
    let parent = nodes.get(pointer).parent;
    parent !== undefined;
    parent = nodes.get(parent).parent
  )
    if (merging.has(parent)) return true;
  return false;
}

const within = (error, pointer) =>
  error.instancePath === pointer ||
  error.instancePath.startsWith(`${pointer}/`);

/** The message of an Ajv error by its keyword; undefined reports nothing. */
const KEYWORD_MESSAGES = {
  type: ({ data, schema }) =>
    `expected ${typeNames(schema)}, got ${jsonType(data)}`,
  enum: ({ data, schema }) =>
    `expected one of ${schema
      .filter((option) => option !== null)
      .map((option) => JSON.stringify(option))
      .join(', ')}, got ${JSON.stringify(data)}`,
  pattern: ({ data, schema }) =>
    `${JSON.stringify(data)} does not match ${schema}`,
  minimum: ({ data, schema }) => `${data} is less than ${schema}`,
  maximum: ({ data, schema }) => `${data} is greater than ${schema}`,
  // The walk reports the keys no concept documents; see walkKeys.
  unevaluatedProperties: () => undefined,
};

/** The Ajv errors of a keyword which are not yet dropped. */
const pending = (state, keyword) =>
  state.ajvErrors.filter(
    (error) => error.keyword === keyword && !state.dropped.has(error),
  );

/**
Drop the errors of a keyword at a pointer whose schema path is below a
prefix, so that only the errors of one schema are dropped, not those of an
independent schema at the same pointer, eg. the sibling of a reference.
*/
function dropAt(state, keyword, pointer, prefix) {
  for (const error of state.ajvErrors)
    if (
      error.keyword === keyword &&
      error.instancePath === pointer &&
      error.schemaPath.startsWith(prefix)
    )
      state.dropped.add(error);
}

/** The schema path of the schema which holds a keyword, with a slash. */
const holder = (error) =>
  error.schemaPath.slice(0, error.schemaPath.lastIndexOf('/') + 1);

/**
A failed requirement becomes "missing ...", reported once without the errors
of its then. Below an object which merges a template it is exempt. The if of
a rule whose then is a schema, eg. the layers of a locale, adds nothing.
*/
function requirementMessages(state) {
  for (const error of pending(state, 'if')) {
    state.dropped.add(error);
    const rule = error.parentSchema;
    if (!requirement(rule)) continue;
    const then = error.schemaPath.replace(/\/if$/, '/then/');
    for (const inner of state.ajvErrors)
      if (
        within(inner, error.instancePath) &&
        inner.schemaPath.startsWith(then)
      )
        state.dropped.add(inner);
    if (belowTemplate(state.nodes, error.instancePath, state.merging)) {
      state.exempt = true;
      continue;
    }
    const when = conditionText(rule.if);
    state.add(
      error.instancePath,
      true,
      `missing ${requiredNames(rule).join(' or ')}${when ? ` (required when ${when})` : ''}`,
    );
  }
}

/**
A key with several types reports the branch of the value's type, or one
message when no type matches; the branches of other types fail on their type
only. An enum error replaces the type errors of its value. Both only replace
errors of the same schema; an independent schema at the same pointer, eg.
the definition of a reference with a sibling, keeps its errors.
*/
function typeMessages(state) {
  for (const error of pending(state, 'enum')) {
    dropAt(state, 'type', error.instancePath, holder(error));
    dropAt(state, 'anyOf', error.instancePath, holder(error));
  }
  for (const error of pending(state, 'anyOf')) {
    state.dropped.add(error);
    // The type errors of the union's own branches, and of the definitions
    // its branches reference, which Ajv reports at their own schema path.
    dropAt(state, 'type', error.instancePath, `${error.schemaPath}/`);
    for (const path of refTypePaths(error.schema, state.defs))
      dropAt(state, 'type', error.instancePath, path);
    const types = error.schema.map((branch) => branch.type ?? 'object');
    if (!types.some((type) => typeMatches(type, error.data)))
      state.add(
        error.instancePath,
        false,
        `expected ${typeNames(types)}, got ${jsonType(error.data)}`,
      );
  }
}

/**
The schema paths of the type keywords of the definitions which the branches
of a union reference, following a definition which references another, eg.
a layer and its partial definition.
*/
function refTypePaths(branches, defs = {}) {
  const paths = [];
  for (const branch of branches) {
    let ref = branch.$ref;
    const seen = new Set();
    while (ref?.startsWith('#/$defs/') && !seen.has(ref)) {
      seen.add(ref);
      paths.push(`${ref}/type`);
      ref = defs[ref.split('/').pop()]?.$ref;
    }
  }
  return paths;
}

/** The messages of the remaining errors by their keyword. */
function keywordMessages(state) {
  for (const error of state.ajvErrors) {
    if (state.dropped.has(error)) continue;
    const message = Object.hasOwn(KEYWORD_MESSAGES, error.keyword)
      ? KEYWORD_MESSAGES[error.keyword](error)
      : error.message;
    if (message !== undefined) state.add(error.instancePath, false, message);
  }
}

/**
The messages of the Ajv errors of a value, and of the keys of closed objects
which no concept documents, in document order with a missing key before the
errors of its object's keys. Returns the messages, the same as details with
their path, keys and message apart, and whether a requirement was exempt below
a template.
*/
function errorMessages(ajvErrors, nodes, merging, closed, defs) {
  const messages = [];
  const state = {
    ajvErrors,
    nodes,
    merging,
    defs,
    dropped: new Set(),
    exempt: false,
    add(pointer, missing, text) {
      const { path, keys, index } = nodes.get(pointer);
      messages.push({
        index,
        missing,
        detail: { path, keys, pointer, message: text },
        text: `${missing ? path || 'workspace' : path}: ${text}`,
      });
    },
  };
  requirementMessages(state);
  typeMessages(state);
  keywordMessages(state);
  for (const pointer of closed)
    state.add(pointer, false, 'not allowed; no concept documents it');
  messages.sort(
    (a, b) => a.index - b.index || Number(b.missing) - Number(a.missing),
  );
  const unique = new Map();
  for (const { text, detail } of messages)
    if (!unique.has(text)) unique.set(text, detail);
  return {
    errors: [...unique.keys()],
    details: [...unique.values()],
    exempt: state.exempt,
  };
}

/** A property which a reference and its sibling properties both declare. */
const BOTH = Symbol('both');

/**
Merge a reference with its definition. As in JSON Schema, a key which both
declare must match both, eg. the icon of a theme category is a style icon.
The value selects the keys of a definition with refs, see typedKeys.
*/
function resolveRef(schema, defs, value) {
  const def = defs[schema.$ref.split('/').pop()];
  const { $ref, ...rest } = schema;
  const properties = {
    ...def.properties,
    ...typedProperties(def, value, defs),
  };
  for (const [key, property] of Object.entries(rest.properties ?? {}))
    properties[key] = Object.hasOwn(properties, key)
      ? { [BOTH]: [properties[key], property] }
      : property;
  return { ...def, ...rest, properties };
}

/**
Walk a value along the schema and collect the pointers of its keys which no
schema declares: not allowed where the object is closed, otherwise
undocumented unless the object is open. Ajv reports unevaluated keys too, but
JSON Schema drops the annotations of a failing subschema, so a key next to an
error would be reported although it is documented. A key with several types
follows the branch of the value's type; a value of the wrong type is Ajv's
error and is not walked.
*/
function walkKeys(schema, value, pointer, context, open = false) {
  if (schema[BOTH]) {
    for (const option of schema[BOTH])
      walkKeys(option, value, pointer, context, open);
  } else if (schema.$ref?.includes('/properties/')) {
    // A key of another root, see typedKeys.
    const [, , def, , key] = schema.$ref.split('/');
    walkKeys(context.defs[def].properties[key], value, pointer, context, open);
  } else if (schema.$ref) {
    // A layer or locale, or its partial definition, which merges a template.
    const root = schema.$ref
      .split('/')
      .pop()
      .replace(/-partial$/, '');
    if (
      MERGE_ROOTS.has(root) &&
      jsonType(value) === 'object' &&
      MERGE_KEYS.some(
        (key) =>
          key.startsWith(`${root}.`) &&
          Object.hasOwn(value, key.slice(root.length + 1)),
      )
    )
      context.merging.add(pointer);
    walkKeys(
      resolveRef(schema, context.defs, value),
      value,
      pointer,
      context,
      open,
    );
  } else if (schema.anyOf) {
    const branch = schema.anyOf.find((option) =>
      typeMatches(option.type ?? 'object', value),
    );
    if (branch) walkKeys(branch, value, pointer, context, schema['x-xyz-open']);
  } else if (!schema.type || typeMatches(schema.type, value)) {
    walkItems(schema, value, pointer, context);
    walkObject(schema, value, pointer, context, open);
  }
}

/** Walk the items of an array. */
function walkItems(schema, value, pointer, context) {
  if (!Array.isArray(value) || !schema.items) return;
  value.forEach((item, index) =>
    walkKeys(schema.items, item, `${pointer}/${index}`, context),
  );
}

/** The schema of a key of an object: a property, or a named map entry. */
const keySchema = (schema, key) =>
  schema.properties?.[key] ??
  (jsonType(schema.additionalProperties) === 'object'
    ? schema.additionalProperties
    : undefined);

/** Walk the keys of an object and collect those no schema declares. */
function walkObject(schema, value, pointer, context, open) {
  if (jsonType(value) !== 'object') return;
  for (const [key, child] of Object.entries(value)) {
    const childPointer = `${pointer}/${pointerSegment(key)}`;
    const childSchema = keySchema(schema, key);
    if (childSchema) walkKeys(childSchema, child, childPointer, context);
    else if (schema.unevaluatedProperties === false)
      context.closed.push(childPointer);
    else if (!open && !schema['x-xyz-open'])
      context.undocumented.push(childPointer);
  }
}

const validators = new WeakMap();

/** The Ajv validator of a schema, compiled once. */
function schemaValidator(schema) {
  if (!validators.has(schema))
    validators.set(schema, ajvValidator(schema, { verbose: true }));
  return validators.get(schema);
}

/**
Validate a workspace, or a locale or layer with the def name, against the
schema. Ajv decides whether the value is valid; its errors become readable
messages, and a walk adds the keys no concept documents. Returns the errors,
their details { path, keys, pointer, message }, with the JSON Pointer of the
key in the value, and the undocumented key paths, all in document order. A key may contain a dot or colon, so a reader of an error takes
its details rather than splitting the text. A requirement of an
object below a layer or locale which merges a template is not reported,
since the template may supply the key.
*/
export function validateWorkspace(schema, value, def) {
  const nodes = instanceNodes(value, def ?? '');
  const ajv = schemaValidator(schema)(value, def);
  // A definition validated on its own is closed like a reference to it.
  const closed = schema.unevaluatedProperties === false && {
    unevaluatedProperties: false,
  };
  const target = def ? { $ref: `#/$defs/${def}`, ...closed } : schema;
  const context = {
    defs: schema.$defs,
    closed: [],
    undocumented: [],
    merging: new Set(),
  };
  walkKeys(target, value, '', context);
  const byIndex = (pointers) =>
    pointers
      .map((pointer) => nodes.get(pointer))
      .sort((a, b) => a.index - b.index);
  const { errors, details, exempt } = errorMessages(
    ajv.errors,
    nodes,
    context.merging,
    context.closed,
    schema.$defs,
  );
  // An error which the messages do not cover is still reported.
  if (!ajv.valid && !errors.length && !exempt) {
    const path = def ?? 'workspace';
    const message = String(ajv.errors[0]?.message);
    errors.push(`${path}: ${message}`);
    details.push({ path, keys: def ? [def] : [], pointer: '', message });
  }
  return {
    errors,
    details,
    undocumented: byIndex(context.undocumented).map((node) => node.path),
  };
}

/**
Generalise a concrete path to a readable key pattern, eg.
locales.uk.layers.osm.infoj[2].field to locales.*.layers.*.infoj[].field.
*/
export const keyPattern = (path) =>
  path
    .replace(/\[\d+\]/g, '[]')
    .replace(
      /(^|\.)(locales|layers|templates|dataviews|themes|roles|tables|geoms|labels|hovers|svgTemplates|svg_templates)\.[^.]+/g,
      '$1$2.*',
    );

/** Template contents are partial layers, locales or queries and not checked. */
const templateContent = (path) => /^templates\.[^.]+\./.test(path);

const XYZ_ASSETS = 'apps/xyz/tests/assets';

/**
Workspaces of the repository tests, checked for undocumented keys. The XYZ
fixture of composition errors, test_workspace.json, is invalid on purpose.
*/
export const TEST_WORKSPACES = [
  'apps/mapp/tests/workspaces/_workspace.json',
  'apps/ui/tests/workspaces/_workspace.json',
  'packages/testhost/workspaces/testview.json',
  'public/workspace.json',
  ...[
    '_workspace.json',
    'nested_roles/sibling_workspace.json',
    'nested_roles/workspace.json',
    'query_workspace.json',
    'roles_object_workspace.json',
    'view.json',
    'workspace_cache_sources.json',
    'workspace_locale.json',
    'workspace_locale_layers.json',
    'workspace_locale_layers_templates.json',
    'workspace_locales.json',
    'workspace_locales_layers.json',
    'workspace_nested_locales.json',
  ].map((file) => `${XYZ_ASSETS}/${file}`),
];

/**
The directory file: sources of a test workspace resolve from. The XYZ API
tests run with apps/xyz as XYZ_CWD; the other workspaces name paths from the
repository root.
*/
const sourceRoot = (root, file) =>
  file.startsWith(`${XYZ_ASSETS}/`) ? resolve(root, 'apps/xyz') : root;

/** The def of a template from its content: a locale has layers, a layer a format. */
const templateDef = (template) =>
  template.layers ? 'locale' : template.format ? 'layer' : undefined;

/** Workspaces and their file templates as [label, value, def] for validation. */
export function testObjects(root) {
  const objects = [];
  for (const file of TEST_WORKSPACES) {
    const path = resolve(root, file);
    if (!existsSync(path)) continue;
    const workspace = JSON.parse(readFileSync(path, 'utf8'));
    objects.push([file, workspace, undefined]);
    const sources = sourceRoot(root, file);
    for (const template of Object.values(workspace.templates ?? {})) {
      const src = /^file:(.+\.json)$/.exec(template?.src ?? '')?.[1];
      const value =
        src && existsSync(resolve(sources, src))
          ? JSON.parse(readFileSync(resolve(sources, src), 'utf8'))
          : template;
      const def = templateDef(value);
      const label = src ? relative(root, resolve(sources, src)) : file;
      if (def) objects.push([label.split(sep).join('/'), value, def]);
    }
  }
  return objects;
}

/**
Keys which test workspaces use as test data, not as configuration, and
which no concept documents. Each key is only exempt in its own fixture, so
the same key in any other workspace is still reported.
*/
const TEST_DATA_KEYS = {
  // A marker which the getLayer test expects from locale.layer.
  'apps/xyz/tests/assets/_workspace.json': ['locale.layer.locale_layer'],
  // A nested source of the workspace cache test.
  'apps/xyz/tests/assets/cache_sources/shared_layer.json': ['layer.nested'],
  // A table named in the layer, which the query tests may not write to.
  'apps/xyz/tests/assets/query_workspace.json': [
    'locale.layers.*.infoj[].table',
  ],
};

/**
Validate the repository test workspaces. Returns type errors and the
undocumented key patterns with a file which uses each.
*/
export function checkTestWorkspaces(root, schema) {
  const errors = [];
  const undocumented = new Map();
  for (const [label, value, def] of testObjects(root)) {
    const result = validateWorkspace(schema, value, def);
    errors.push(...result.errors.map((error) => `${label}: ${error}`));
    for (const path of result.undocumented.filter((p) => !templateContent(p)))
      if (!TEST_DATA_KEYS[label]?.includes(keyPattern(path)))
        undocumented.set(keyPattern(path), label);
  }
  return { errors, undocumented };
}

/** Validate an example; undocumented keys outside templates are returned. */
export function checkExample(schema, workspace) {
  const result = validateWorkspace(schema, workspace);
  return {
    errors: result.errors,
    undocumented: result.undocumented.filter((path) => !templateContent(path)),
  };
}

/** The schema files and their content as [path, text]. */
const schemaFiles = (root) =>
  [
    [SCHEMA_PATH, buildSchema(root)],
    [STRICT_SCHEMA_PATH, buildSchema(root, { strict: true })],
  ].map(([path, schema]) => [path, `${JSON.stringify(schema, null, 2)}\n`]);

/** Write both schemas and return their paths. */
export function writeSchema(root) {
  return schemaFiles(root).map(([path, text]) => {
    writeFileSync(resolve(root, path), text);
    return path;
  });
}

/** The committed schemas which are missing or differ from the concepts. */
export function staleSchemas(root) {
  return schemaFiles(root)
    .filter(([path, text]) => {
      const file = resolve(root, path);
      return (
        !existsSync(file) ||
        readFileSync(file, 'utf8').replace(/\r\n/g, '\n') !== text
      );
    })
    .map(([path]) => path);
}

const main = process.argv[1] && realpathSync(resolve(process.argv[1]));
if (main === realpathSync(fileURLToPath(import.meta.url))) {
  console.log(
    writeSchema(fileURLToPath(new URL('../../', import.meta.url))).join('\n'),
  );
}
