/**
## /utils/knowledge/ajv

Compile the generated workspace schemas with Ajv, a standard JSON Schema
2020-12 validator. validateWorkspace in schema.mjs uses it and translates its
errors, so the knowledge check validates with the schemas it publishes.

Ajv rejects unknown keywords (strictSchema). The x-xyz annotations are
registered as keywords without validation, so any other unknown keyword in a
generated schema fails. strictTypes stays off: a key with several types has
its value constraints, eg. pattern, beside anyOf, which is valid JSON Schema
since pattern applies only to strings.

@requires ajv/dist/2020

@module /utils/knowledge/ajv
*/
import Ajv2020 from 'ajv/dist/2020.js';

/** The x-xyz annotations of the generated schemas, which Ajv does not validate. */
export const ANNOTATIONS = [
  'x-xyz-concept',
  'x-xyz-deprecated',
  'x-xyz-formats',
  'x-xyz-open',
  'x-xyz-recommended',
  'x-xyz-required',
  'x-xyz-requires',
];

/**
@function ajvValidator

@description
Compile a generated workspace schema with Ajv. The returned function
validates a workspace, or a locale or layer with the def name. A definition
validated on its own is closed like a reference to it, as in
validateWorkspace.

@param {Object} schema A schema from buildSchema.
@param {Object} [options]
@param {boolean} [options.verbose] Add the data, schema and parent schema to each error.
@returns {Function} (value, def) => { valid, errors } with the Ajv errors.
*/
export function ajvValidator(schema, { verbose = false } = {}) {
  const ajv = new Ajv2020({
    allErrors: true,
    strictSchema: true,
    strictTypes: false,
    verbose,
  });
  for (const keyword of ANNOTATIONS) ajv.addKeyword(keyword);
  ajv.addSchema(schema);

  const compiled = new Map();
  const validator = (def) => {
    if (!compiled.has(def)) {
      const target = def
        ? {
            $ref: `${schema.$id}#/$defs/${def}`,
            ...(schema.unevaluatedProperties === false && {
              unevaluatedProperties: false,
            }),
          }
        : { $ref: schema.$id };
      compiled.set(def, ajv.compile(target));
    }
    return compiled.get(def);
  };

  return (value, def) => {
    const validate = validator(def);
    const valid = validate(value);
    return { valid, errors: validate.errors ?? [] };
  };
}
