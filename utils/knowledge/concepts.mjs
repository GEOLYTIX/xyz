/**
XYZ concept rules beyond OKF: workspace key metadata, executable examples,
Feature headings and the concept size budget. See
knowledge/workflows/authoring.md.
*/

/** XYZ extension key listing the workspace keys a concept owns. */
export const KEYS = 'x-xyz-keys';

/**
Roots of a workspace key path: the workspace objects a key belongs to. They
name the objects as workspace authors know them; the JSDoc typedefs differ for
`style` (layer-style, feature-style), `entry` (infoj-entry) and `filter`
(filterTypes), and `theme` has no typedef.
*/
export const KEY_ROOTS = [
  'workspace',
  'locale',
  'layer',
  'style',
  'theme',
  'entry',
  'dataview',
  'filter',
];

/** Segments are names, `*` for a named map, with `[]` for an array. */
const KEY_PATH = new RegExp(
  `^(?:${KEY_ROOTS.join('|')})(?:\\[\\])?(?:\\.(?:\\*|[A-Za-z_$][\\w$-]*)(?:\\[\\])?)*$`,
);

export const KEY_TYPES = [
  'string',
  'number',
  'integer',
  'boolean',
  'object',
  'array',
];

/**
Values of layer.format, the keys of the MAPP format registry
(apps/mapp/lib/layer/format/_format.mjs). A test keeps them in sync.
*/
export const LAYER_FORMATS = [
  'cluster',
  'geojson',
  'googleMapTiles',
  'mapboxStyle',
  'maplibre',
  'mvt',
  'tiles',
  'vector',
  'wkt',
];

/** Lines per concept file before the checker warns. */
export const LINE_BUDGET = 150;

/** Fixed headings of a Feature concept. */
export const FEATURE_HEADINGS = [
  'Behaviour',
  'Flow',
  'Where to change',
  'Tests',
  'Pitfalls',
];

const list = (value) =>
  value === undefined ? [] : Array.isArray(value) ? value : [value];

/**
Fields of an x-xyz-keys entry. An unknown field fails the entry, eg. the rest
of an unquoted description after a comma, which YAML reads as another key.
*/
const ENTRY_FIELDS = [
  'key',
  'type',
  'description',
  'default',
  'enum',
  'examples',
  'deprecated',
  'formats',
  'requires',
  'required',
  'pattern',
  'minimum',
  'maximum',
  'recommended',
  'open',
  'ref',
  'repeatable',
];

const rethrow = (error) => {
  throw error;
};

/**
The well-formed x-xyz-keys entries of a concept. Each malformed entry is
passed to report, which throws by default: agents generate workspaces from
the entries.
*/
export function keyEntries(metadata, report = rethrow) {
  const entries = metadata?.[KEYS];
  if (entries === undefined) return [];
  if (!Array.isArray(entries)) {
    report(new Error(`${KEYS} must be an array`));
    return [];
  }
  return entries.filter((entry) => {
    try {
      checkEntry(entry);
      return true;
    } catch (error) {
      report(error);
      return false;
    }
  });
}

/** Validate the x-xyz-keys entries of a concept and return their key paths. */
export const checkKeys = (metadata, report) =>
  keyEntries(metadata, report).map((entry) => entry.key);

/** Throw on a malformed x-xyz-keys entry; return its key path. */
function checkEntry(entry) {
  if (entry === null || typeof entry !== 'object' || Array.isArray(entry))
    throw new Error(`${KEYS} entries must be mappings with key and type`);
  if (typeof entry.key !== 'string' || !KEY_PATH.test(entry.key))
    throw new Error(`${KEYS}: invalid key path ${JSON.stringify(entry.key)}`);
  const unknown = Object.keys(entry).find(
    (field) => !ENTRY_FIELDS.includes(field),
  );
  if (unknown !== undefined)
    throw new Error(
      `${KEYS}: ${entry.key} has unknown field ${JSON.stringify(unknown)}; check its spelling, or quote a description which contains a comma`,
    );
  const types = list(entry.type);
  if (!types.length || !types.every((type) => KEY_TYPES.includes(type)))
    throw new Error(
      `${KEYS}: ${entry.key} type must be one or more of ${KEY_TYPES.join(', ')}`,
    );
  for (const field of ['formats', 'requires']) {
    if (!list(entry[field]).every((value) => typeof value === 'string'))
      throw new Error(`${KEYS}: ${entry.key} ${field} must be strings`);
  }
  const format = list(entry.formats).find(
    (value) => !LAYER_FORMATS.includes(value),
  );
  if (format)
    throw new Error(`${KEYS}: ${entry.key} has unknown layer format ${format}`);
  checkAnnotations(entry, types);
  checkConstraints(entry, types);
  if (entry.ref !== undefined && !KEY_ROOTS.includes(entry.ref))
    throw new Error(
      `${KEYS}: ${entry.key} ref must be one of ${KEY_ROOTS.join(', ')}`,
    );
  const invalid = list(entry.requires).find((key) => !KEY_PATH.test(key));
  if (invalid)
    throw new Error(`${KEYS}: ${entry.key} requires invalid key ${invalid}`);
  return entry.key;
}

/** The key types a scalar enum value may have. */
const scalarTypes = (value) =>
  typeof value === 'string'
    ? ['string']
    : typeof value === 'boolean'
      ? ['boolean']
      : Number.isInteger(value)
        ? ['integer', 'number']
        : typeof value === 'number'
          ? ['number']
          : [];

/**
Throw on a list of values which is empty or does not match the key's types.
`enum` lists the only valid values; `examples` the known values of a key
which plugins can extend, eg. the layer formats.
*/
function checkValues(entry, types, field) {
  const values = entry[field];
  if (values === undefined) return;
  if (!Array.isArray(values) || !values.length)
    throw new Error(`${KEYS}: ${entry.key} ${field} must be a list of values`);
  const invalid = values.find(
    (value) => !scalarTypes(value).some((type) => types.includes(type)),
  );
  if (invalid !== undefined)
    throw new Error(
      `${KEYS}: ${entry.key} ${field} value ${JSON.stringify(invalid)} does not match its type`,
    );
}

/** Throw on a malformed description, enum, examples or deprecated annotation. */
function checkAnnotations(entry, types) {
  if (
    entry.description !== undefined &&
    (typeof entry.description !== 'string' || !entry.description.trim())
  )
    throw new Error(`${KEYS}: ${entry.key} description must be text`);
  checkValues(entry, types, 'enum');
  checkValues(entry, types, 'examples');
  if (entry.enum !== undefined && entry.examples !== undefined)
    throw new Error(`${KEYS}: ${entry.key} has both enum and examples`);
  if (
    entry.deprecated !== undefined &&
    typeof entry.deprecated !== 'boolean' &&
    (typeof entry.deprecated !== 'string' || !entry.deprecated.trim())
  )
    throw new Error(
      `${KEYS}: ${entry.key} deprecated must be true or the replacement`,
    );
}

/** The parent path of a key, eg. layer.style for layer.style.theme. */
export const parentKey = (key) => key.replace(/(?:\.[^.]+|\[\])$/, '');

/** The last segment of a key path. */
export const keyName = (key) => key.slice(parentKey(key).length + 1);

const isScalar = (value) => scalarTypes(value).length > 0;

/**
Normalise a required field: true, or a mapping with `when` (sibling keys and
the values which make the key required), `with` (sibling keys whose presence
makes it required) and `or` (sibling keys which satisfy the requirement
instead).
*/
export function requiredRule(entry) {
  if (entry.required === undefined || entry.required === false) return;
  if (entry.required === true) return { when: {}, with: [], or: [] };
  return {
    when: entry.required.when ?? {},
    with: list(entry.required.with),
    or: list(entry.required.or),
  };
}

const failure = (entry) => (message) => {
  throw new Error(`${KEYS}: ${entry.key} ${message}`);
};

/** Throw on a malformed pattern, minimum, maximum or required field. */
function checkConstraints(entry, types) {
  const fail = failure(entry);
  if (entry.pattern !== undefined) {
    if (!types.includes('string')) fail('pattern needs type string');
    try {
      new RegExp(entry.pattern, 'u');
    } catch {
      fail('pattern must be a regular expression');
    }
  }
  for (const field of ['minimum', 'maximum']) {
    if (entry[field] === undefined) continue;
    if (!Number.isFinite(entry[field])) fail(`${field} must be a number`);
    if (!types.includes('number') && !types.includes('integer'))
      fail(`${field} needs type number or integer`);
  }
  if (entry.minimum > entry.maximum) fail('minimum exceeds maximum');
  checkRecommended(entry, types);
  checkObjectFields(entry, types);
  checkRequired(entry);
}

/**
Throw on a malformed recommended field: a mapping of minimum and maximum
numbers within the minimum and maximum of the key. A value outside it is
valid but warned on in composed layers.
*/
function checkRecommended(entry, types) {
  if (entry.recommended === undefined) return;
  const fail = failure(entry);
  const { recommended } = entry;
  if (
    recommended === null ||
    typeof recommended !== 'object' ||
    Array.isArray(recommended)
  )
    fail('recommended must be a mapping of minimum and maximum');
  const fields = Object.keys(recommended);
  if (
    !fields.length ||
    !fields.every((f) => ['minimum', 'maximum'].includes(f))
  )
    fail('recommended must be a mapping of minimum and maximum');
  if (!types.includes('number') && !types.includes('integer'))
    fail('recommended needs type number or integer');
  if (!fields.every((field) => Number.isFinite(recommended[field])))
    fail('recommended minimum and maximum must be numbers');
  if (recommended.minimum > recommended.maximum)
    fail('recommended minimum exceeds maximum');
  const below = (value) => entry.minimum !== undefined && value < entry.minimum;
  const above = (value) => entry.maximum !== undefined && value > entry.maximum;
  if (
    fields.some(
      (field) => below(recommended[field]) || above(recommended[field]),
    )
  )
    fail('recommended must be within minimum and maximum');
}

/** Throw on a malformed open or repeatable field. */
function checkObjectFields(entry, types) {
  const fail = failure(entry);
  if (entry.open !== undefined && entry.open !== true)
    fail('open must be true');
  if (entry.open && !types.includes('object')) fail('open needs type object');
  if (entry.repeatable !== undefined && entry.repeatable !== true)
    fail('repeatable must be true');
  // An array of the object form, eg. style.icon; a ref already has its items.
  if (
    entry.repeatable &&
    (!types.includes('object') || !types.includes('array') || entry.ref)
  )
    fail('repeatable needs types object and array, without ref');
}

/** Throw on a malformed required field or one which names no sibling key. */
function checkRequired(entry) {
  const fail = failure(entry);
  const required = entry.required;
  if (required === undefined || typeof required === 'boolean') return;
  const keys = Object.keys(required ?? {});
  if (
    required === null ||
    typeof required !== 'object' ||
    Array.isArray(required) ||
    !keys.length ||
    keys.some((key) => !['when', 'with', 'or'].includes(key))
  )
    fail('required must be true or a mapping with when, with and or');
  const rule = requiredRule(entry);
  if (
    typeof rule.when !== 'object' ||
    Array.isArray(rule.when) ||
    Object.values(rule.when).some((values) => !list(values).every(isScalar))
  )
    fail('required.when must map keys to values');
  const parent = parentKey(entry.key);
  const outside = [...Object.keys(rule.when), ...rule.with, ...rule.or].find(
    (key) => typeof key !== 'string' || parentKey(key) !== parent,
  );
  if (outside !== undefined)
    fail(`required refers to ${outside}, which is not a sibling key`);
}

/**
The keys each entry refers to, as [key, target] pairs: the keys it requires
and the sibling keys of its required rule. Each target must have an owner.
*/
export const requirements = (metadata) =>
  keyEntries(metadata, () => {}).flatMap((entry) => {
    const rule = requiredRule(entry);
    const targets = [
      ...list(entry.requires),
      ...Object.keys(rule?.when ?? {}),
      ...(rule?.with ?? []),
      ...(rule?.or ?? []),
    ];
    return targets.map((target) => [entry.key, target]);
  });

/** Text of the inline children of a heading token. */
const headingText = (tokens, index) => tokens[index + 1]?.content.trim() ?? '';

/** Headings of a parsed body, with their level. */
export function headings(tokens) {
  const result = [];
  tokens.forEach((token, index) => {
    if (token.type === 'heading_open')
      result.push({
        level: Number(token.tag.slice(1)),
        text: headingText(tokens, index),
        index,
      });
  });
  return result;
}

/**
The JSON code blocks in the `Examples` section, at any heading level. The
section ends at the next heading of the same or a higher level.
*/
export function examples(tokens) {
  const blocks = [];
  let level;
  tokens.forEach((token, index) => {
    if (token.type === 'heading_open') {
      const current = Number(token.tag.slice(1));
      if (level !== undefined && current <= level) level = undefined;
      if (headingText(tokens, index) === 'Examples') level = current;
    }
    if (
      level !== undefined &&
      token.type === 'fence' &&
      /^json\b/.test(token.info)
    )
      blocks.push({ text: token.content, line: (token.map?.[0] ?? 0) + 1 });
  });
  return blocks;
}

/**
Check the concept rules which depend on the body. Each example which does
not parse is passed to report, which throws by default; a Workspace Key
concept without an example and a Feature without its headings warn.
*/
export function checkBody(metadata, tokens, lines, warn, report = rethrow) {
  if (lines > LINE_BUDGET)
    warn(`Concept has ${lines} lines; split it below ${LINE_BUDGET}`);
  const blocks = examples(tokens);
  for (const block of blocks) {
    try {
      JSON.parse(block.text);
    } catch (error) {
      report(
        new Error(
          `Example at line ${block.line} is not JSON: ${error.message}`,
        ),
      );
    }
  }
  if (metadata.type === 'Workspace Key' && !blocks.length)
    warn('Workspace Key concept has no JSON example under Examples');
  if (metadata.type === 'Feature') {
    const texts = new Set(headings(tokens).map((heading) => heading.text));
    const missing = FEATURE_HEADINGS.filter((heading) => !texts.has(heading));
    if (missing.length)
      warn(`Feature concept is missing headings: ${missing.join(', ')}`);
  }
  return blocks;
}
