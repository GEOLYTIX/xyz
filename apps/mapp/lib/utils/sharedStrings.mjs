/**
### /utils/sharedStrings

The module exports the default sharedStrings utility method.

@module /utils/sharedStrings
*/

/**
@function sharedStrings

@description
The response of the workspace/locale endpoint has a sharedStrings array if requested with the `shared_strings=true` param. Long strings which occur more than once in the locale, eg. SVG icons, are sent once in this array. Each occurrence is a reference object with the array index, eg. `{ "$string": 0 }`.

The method replaces the references with the strings and removes the sharedStrings from the locale. The locale is then the same as a locale requested without the param.

The method must be called before the locale is used to create a mapview, or the layers are added to a mapview.

@param {Object} locale The response from the workspace/locale endpoint.
@property {Array} [locale.sharedStrings] The shared strings.
@returns {Object} The locale argument. Locales without sharedStrings and errors are returned unchanged.
*/
export default function sharedStrings(locale) {
  if (!Array.isArray(locale?.sharedStrings)) return locale;

  const strings = locale.sharedStrings;

  delete locale.sharedStrings;

  assignStrings(locale, strings);

  return locale;
}

/**
@function assignStrings

@description
Replaces the references in an object or array with the strings. The method is called recursively for nested objects and arrays.

@param {Object} obj The object or array to modify.
@param {Array} strings The shared strings.
*/
function assignStrings(obj, strings) {
  for (const [key, value] of Object.entries(obj)) {
    if (!value || typeof value !== 'object') continue;

    if (Object.hasOwn(value, '$string')) {
      obj[key] = strings[value.$string];
      continue;
    }

    assignStrings(value, strings);
  }
}
