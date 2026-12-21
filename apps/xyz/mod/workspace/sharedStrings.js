/**
## /workspace/sharedStrings

The sharedStrings module exports a method to return long strings once in the response of the workspace/locale endpoint.

@module /workspace/sharedStrings
*/

/**
Shorter strings are not shared.
*/
const MIN_LENGTH = 256;

/**
@function sharedStrings

@description
A template is merged into every layer which uses the template. Long strings, eg. the SVG icons in the categories of a theme, would be repeated in the locale response for every layer.

Strings which occur more than once anywhere in the locale are returned once in the sharedStrings array. Each occurrence is replaced with a reference object to the array index, eg. `{ "$string": 0 }`. The `$string` key is reserved and must not be used in a workspace.

The method returns a copy. The locale argument may have references to the cached workspace and is not modified.

The response must be parsed by the mapp.utils.sharedStrings() method before the locale is used.

@param {Object} locale A composed locale.
@returns {Object} A copy of the locale with the sharedStrings array, or the locale argument if no strings are shared.
*/
export default function sharedStrings(locale) {
  const counts = new Map();

  countStrings(locale, counts);

  const strings = [...counts.keys()].filter((string) => counts.get(string) > 1);

  if (!strings.length) return locale;

  const references = new Map(
    strings.map((string, index) => [string, { $string: index }]),
  );

  return { ...replaceStrings(locale, references), sharedStrings: strings };
}

/**
@function countStrings

@description
Counts the occurrences of each long string in the value. The method is called recursively for the values of objects and arrays.

@param {*} value The value to search.
@param {Map} counts The number of occurrences by string.
*/
function countStrings(value, counts) {
  if (typeof value === 'string') {
    if (value.length < MIN_LENGTH) return;

    counts.set(value, (counts.get(value) ?? 0) + 1);
    return;
  }

  if (!value || typeof value !== 'object') return;

  for (const child of Object.values(value)) countStrings(child, counts);
}

/**
@function replaceStrings

@description
Returns a copy of the value in which strings are replaced with their reference. The method is called recursively for the values of objects and arrays.

@param {*} value The value to copy.
@param {Map} references The reference objects by string.
@returns {*} The copy.
*/
function replaceStrings(value, references) {
  if (typeof value === 'string') return references.get(value) ?? value;

  if (!value || typeof value !== 'object') return value;

  if (Array.isArray(value)) {
    return value.map((item) => replaceStrings(item, references));
  }

  return Object.fromEntries(
    Object.entries(value).map(([key, child]) => [
      key,
      replaceStrings(child, references),
    ]),
  );
}
