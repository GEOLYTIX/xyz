/**
## /layer/themes/categorized

The layer theme module exports a method for categorized themes.

@module /layer/themes/categorized
*/

/**
The category indexes keyed by the theme.categories array. The WeakMap keeps the indexes out of the theme, which may be cloned or stored in a user locale.
*/
const categoryIndexes = new WeakMap();

/**
@function categorized

@description
The categorized theme method will assign a style from category matching the features properties.

Cluster features may not be styled by a categorized theme.

@param {Object} theme The theme configuration object.
@param {Object} feature The feature object.
@property {Array} theme.categories
@property {string} [theme.field] The feature property field to theme.
@property {Object} feature.properties
@property {Array} [properties.features] A cluster feature will have a features array property.
*/
export default function categorized(theme, feature) {
  // The categorized theme requires feature.properties.
  if (!feature.properties) return;

  // Cluster features can not be styled by category.
  if (feature.properties.features?.length > 1) return;

  if (themeFieldsLookup(theme, feature)) {
    // Do not assign theme.field is theme.fields are parsed.
    return;
  }

  const catValue = feature.properties[theme.field];

  const cat = findCategory(categoryIndex(theme.categories).values, catValue);

  if (!cat) return;

  if (cat.style === null) {
    feature.style = null;
    return;
  }

  // Spread cat style to retain scale property
  feature.style = {
    ...feature.style,
    ...cat.style,
  };
}

/**
@function themeFieldsLookup

@description
For categorical themes on multiple fields, the themeFieldsLookup function will loop through the theme.fields and apply an array of icon styles to the feature.style.icon property for each matching category.

The feature.style will be null if the matching category for any of the theme.fields has a null style [eg. the category is toggled off in the legend]. The feature is filtered out and must not be rendered with the icons from the remaining fields.

The icon styles array will not be reassigned if it already exists on the feature.style to prevent parsing the theme.categories on every feature in the render.

@param {Object} theme The theme configuration object.
@param {Object} feature The feature object.
@property {Array} theme.categories
@property {array} [theme.fields] A fields array to style multiple feature properties.
@property {Object} feature.properties
*/
function themeFieldsLookup(theme, feature) {
  if (!Array.isArray(theme.fields)) return;

  const icons = [];

  for (const field of theme.fields) {
    // Get the field value from feature properties
    const catValue = feature.properties[field];

    // Find category matching field and catValue
    const cat = findCategory(
      categoryIndex(theme.categories).fields.get(field),
      catValue,
    );

    if (!cat) continue;

    // The feature is filtered out by a category on any of the theme fields.
    if (cat.style === null) {
      feature.style = null;
      return true;
    }

    if (!cat.style) continue;

    if (!cat.style.icon) continue;

    Array.isArray(cat.style.icon)
      ? icons.push(...cat.style.icon)
      : icons.push(cat.style.icon);
  }

  feature.style = {
    ...feature.style,
    icon: icons,
  };

  // Do not assign theme.field is theme.fields are parsed.
  return true;
}

/**
@function categoryIndex

@description
The categoryIndex method returns the index to look up the categories by value, and by field and value for themes with multiple fields.

The theme method is called for every feature on each render, and for every feature in a cluster source. Iterating over the categories for each feature would block the browser for themes with many categories.

The index references the category objects. A change to the style of a category, eg. from a legend toggle, does not require a new index. The index is created again if the categories array has been replaced or its length has changed. The value or field of an indexed category must not be changed in place.

@param {Array} categories The theme.categories array.
@returns {Object} The index with a values Map, and a fields Map of values Maps.
*/
function categoryIndex(categories) {
  let index = categoryIndexes.get(categories);

  if (index?.length === categories.length) return index;

  index = {
    fields: new Map(),
    length: categories.length,
    values: new Map(),
  };

  categories.forEach((cat, order) => {
    const entry = { cat, order };

    if (!index.fields.has(cat.field)) index.fields.set(cat.field, new Map());

    for (const values of [index.values, index.fields.get(cat.field)]) {
      // The first category is matched if multiple categories have the same value.
      if (!values.has(cat.value)) values.set(cat.value, entry);
    }
  });

  categoryIndexes.set(categories, index);

  return index;
}

/**
@function findCategory

@description
The findCategory method returns the first category with either the feature value or the URI encoded feature value.

@param {Map} [values] The indexed categories by their value. Undefined if a theme field has no categories.
@param {*} catValue The feature property value.
@returns {Object} The matching category or undefined.
*/
function findCategory(values, catValue) {
  if (!values) return;

  const match = values.get(catValue);
  const encoded = values.get(encodeURIComponent(catValue));

  if (!match || !encoded) return (match || encoded)?.cat;

  return match.order < encoded.order ? match.cat : encoded.cat;
}
