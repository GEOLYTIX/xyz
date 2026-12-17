/**
## /workspace/sharedThemes

The sharedThemes module exports a method to return the categories of layer themes once in the response of the workspace/locale endpoint.

@module /workspace/sharedThemes
*/

/**
The theme properties with the category definitions. These are parsed into theme.categories by the MAPP library.
*/
const CATEGORY_KEYS = ['categories', 'cat', 'cat_arr'];

/**
Categories with a shorter JSON string are not shared.
*/
const MIN_LENGTH = 1024;

/**
@function sharedThemes

@description
A theme from a template is merged into every layer which uses the template. The categories of a theme with many icons can be several MB, and would be repeated in the locale response for every layer.

Identical categories in the themes of different layers are moved into the locale.sharedThemes array. The category property is removed from each theme, and the array index is assigned to the theme.shared object, eg. `"shared": { "categories": 0 }`.

Only the categories are shared. Other theme properties, eg. the field or title, may be different for each layer.

The locale is composed for the requesting user. Categories which have been removed or changed by a role are not identical and will not be shared.

The response must be parsed by the mapp.utils.sharedThemes() method before the layers are used.

@param {Object} locale A composed locale with an array of layers.
@property {Array} locale.layers The composed layers.
@returns {Object} The locale.
*/
export default function sharedThemes(locale) {
  if (!Array.isArray(locale.layers)) return locale;

  const shared = [];

  for (const themes of categoryThemes(locale.layers).values()) {
    if (themes.length < 2) continue;

    shared.push(themes[0].theme[themes[0].key]);

    for (const { key, theme } of themes) {
      delete theme[key];
      theme.shared = { ...theme.shared, [key]: shared.length - 1 };
    }
  }

  if (shared.length) locale.sharedThemes = shared;

  return locale;
}

/**
@function categoryThemes

@description
Collects the themes of all layers by their categories.

@param {Array} layers The composed layers.
@returns {Map} Arrays of themes, with the key of their category property, by the JSON string of the categories.
*/
function categoryThemes(layers) {
  const usage = new Map();

  const entries = layers
    .flatMap(layerThemes)
    .flatMap((theme) => CATEGORY_KEYS.map((key) => ({ key, theme })))
    .filter(({ key, theme }) => theme[key] && typeof theme[key] === 'object');

  for (const entry of entries) {
    const json = JSON.stringify(entry.theme[entry.key]);

    if (json.length < MIN_LENGTH) continue;

    if (!usage.has(json)) usage.set(json, []);

    usage.get(json).push(entry);
  }

  return usage;
}

/**
@function layerThemes

@description
Returns the theme objects from the layer.style. The style.theme or an entry in the style.themes may be a string reference to another theme.

@param {Object} layer A composed layer.
@property {Object} [layer.style] The layer style configuration.
@returns {Array} Array of theme objects.
*/
function layerThemes(layer) {
  return [
    layer.style?.theme,
    ...Object.values(layer.style?.themes ?? {}),
  ].filter((theme) => theme && typeof theme === 'object');
}
