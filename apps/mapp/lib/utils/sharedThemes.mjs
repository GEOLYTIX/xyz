/**
### /utils/sharedThemes

The module exports the default sharedThemes utility method.

@module /utils/sharedThemes
*/

/**
@function sharedThemes

@description
The response of the workspace/locale endpoint has a sharedThemes array if requested with the `shared_themes=true` param. The categories used by the themes of multiple layers are sent once in this array. The theme.shared object of a layer theme has the index for each shared property, eg. `"shared": { "categories": 0 }`.

The method assigns the shared categories to the layer themes and removes the sharedThemes from the locale. The locale is then the same as a locale requested without the param.

The method must be called before the locale is used to create a mapview, or the layers are added to a mapview.

Each theme is assigned its own copy of the categories. The categories are modified by the styleParser and by toggling a category in the legend, which must not affect other layers.

@param {Object} locale The response from the workspace/locale endpoint.
@property {Array} [locale.sharedThemes] The shared categories.
@property {Array} [locale.layers] The layers with references to the shared categories.
@returns {Object} The locale argument. Locales without sharedThemes and errors are returned unchanged.
*/
export default function sharedThemes(locale) {
  if (!Array.isArray(locale?.sharedThemes)) return locale;

  for (const layer of locale.layers) {
    const themes = [
      layer.style?.theme,
      ...Object.values(layer.style?.themes ?? {}),
    ];

    for (const theme of themes) {
      if (!theme?.shared) continue;

      for (const [key, index] of Object.entries(theme.shared)) {
        theme[key] = structuredClone(locale.sharedThemes[index]);
      }

      delete theme.shared;
    }
  }

  delete locale.sharedThemes;

  return locale;
}
