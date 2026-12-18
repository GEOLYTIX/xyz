/**
## /ui/plugins/dark_mode

The module defines a darkTheme object to be applied with the cssColour.setTheme utility.

The spectrum-ui dark_mode plugin switches the color attribute of the `<sp-theme>` element between light and dark. The mapp colour properties are mapped to the Spectrum tokens and follow the theme colour.

@requires /ui/utils/cssColourTheme

@module /ui/plugins/dark_mode
*/

import * as cssColour from '../utils/cssColourTheme.mjs';

/**
@function dark_mode
@description
The dark_mode plugin method adds a button to the mapview controls which allows to toggle the application of a darkTheme defined in this module.

Whether the darkTheme should be applied by default is stored as darkMode flag in the localStorage.
*/
export function dark_mode(plugin, mapview) {
  // If mapbutton doesn't exist, return (for custom views).
  if (!mapview.mapButton) return;

  // localStorage stores boolean with their respective string values.
  let darkMode = mapp.user?.dark_mode;

  // toggle dark_mode if true.
  setSpectrumColor(darkMode);

  const button = mapp.utils.html.node`<button
    title=${mapp.dictionary.dark_mode}
    data-id="dark_mode"
    class="btn-color-mode"
    onclick=${() => {
      // toggle darkMode property
      darkMode = !darkMode;

      if (mapp.user) {
        mapp.user.dark_mode = darkMode;
        void updateUser();
      }

      // Switch the Spectrum theme colour.
      setSpectrumColor(darkMode);

      // change mode icon
      const modeIcon = button.querySelector('span');
      modeIcon.textContent = darkMode ? 'light_mode' : 'dark_mode';
    }}>
    <span class="notranslate material-symbols-outlined">${darkMode ? 'light_mode' : 'dark_mode'}`;

  // If the button container exists, append the dark mode button.
  mapview.mapButton.append(button);
}

/**
@function setSpectrumColor

@description
Sets the color of the sp-theme element and the color-scheme of the document.

@param {boolean} darkMode Whether the dark colour should be set.
*/
function setSpectrumColor(darkMode) {
  const theme = document.querySelector('sp-theme');

  if (theme) theme.color = darkMode ? 'dark' : 'light';

  document.documentElement.style.colorScheme = darkMode ? 'dark' : 'light';
}

/**
@function updateUser
@description
This function updates the user object in the IndexedDB.
Removes roles, admin and, blocked flag from the user to prevent these properties being overwritten.
*/
async function updateUser() {
  // Store the user object in the IndexedDB
  await mapp.utils.userIndexedDB.put({
    store: 'user',
    name: mapp.user.email,
    obj: mapp.user,
  });
}

/**
@function custom_theme
@description
The custom_theme object from the locale will be applied through the cssColourTheme utility.
@param {Object} theme The colourTheme to be applied.
@example
"custom_theme": {
      "primary": "#311250",
      "base": "#f2f2f2",
      "base-secondary": "#f7f7f7",
      "base-tertiary": "#fafafa",
      "font": "#3f3f3f",
      "font-mid": "#858585",
      "font-contrast": "#dddddd",
      "border": "#dddddd",
      "active": "#c864dc",
      "hover": "#939faa",
      "changed": "#ffffa7",
      "info": "#00695c",
      "danger": "#A21309"
    }
*/
export function custom_theme(theme) {
  cssColour.setTheme(theme);
}
