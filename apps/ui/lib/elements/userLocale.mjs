/**
### /ui/elements/userLocale

The module exports a method to create an interface for managing user locales, allowing users to save, list, and delete their custom locales.

@module /ui/elements/userLocale
*/

/**
@function userLocale

@description
Returns a panel with an input field to define the userlocale name and buttons to either put (create or overwrite) a stored userlocale or delete a stored userlocale.
The panel will be disabled during the transaction to save or remove a user locale.

@param {Object} params The userLocale config from the locale.
@param {Object} mapview The mapview object.
@returns {HTMLElement} The panel element containing the userLocale interface.
*/

export default function userLocale(params, mapview) {
  params.localeInput = mapp.utils.html.node`<input
    type="text" value="${decodeURIComponent(mapview.locale.name) || mapview.locale.key}">`;

  params.ulLocales = mapp.utils.html.node`<div class="user-locales">`;

  params.panel = mapp.utils.html.node`
  <div>
    <p>${mapp.dictionary.user_locale_specific}</p>
    <p>${mapp.dictionary.user_locale_context}</p>
    <br>
    <h3>${mapp.dictionary.user_locale_save}</h3>

    <div style="display:flex;">${params.localeInput}
      <button style="font-size: 1.5em;"
        onclick=${async () => await saveLocale(params, mapview)}>
        <span class="notranslate material-symbols-outlined">save</span>
      </button>
    </div>
    ${params.ulLocales}`;

  // Call the listLocales method to render the list of userlocales.
  listLocales(params, mapview).catch(console.error);

  // Return the panel as content to be displayed.
  return params.panel;
}

/**
@function removeLocale
@description
The removeLocale method removes the userlocale from the mapview and calls the listLocales method to update the list of userlocales.
@param {Object} params The userLocale config from the locale.
@param {Object} mapview The mapview object.
@param {string} locale_name The name of the userlocale to be removed.
*/
async function removeLocale(params, mapview, locale_name) {
  params.panel.classList.add('disabled');
  mapview.locale.name = locale_name;
  try {
    await mapp.utils.userLocale.remove(mapview.locale);
    await listLocales(params, mapview);
  } catch (err) {
    console.error(err);
  } finally {
    // The panel is enabled once the list is rendered, or if the transaction failed.
    params.panel.classList.remove('disabled');
  }
}

/**
@function saveLocale
@description
The saveLocale method saves the userlocale to the mapview and calls the listLocales method to update the list of userlocales.
The panel is enabled again when the userlocale could not be saved, and the error is logged.
*/
async function saveLocale(params, mapview) {
  params.panel.classList.add('disabled');
  mapview.locale.name = encodeURIComponent(params.localeInput.value);
  try {
    const response = await mapp.utils.userLocale.putLocale(mapview);

    if (response !== mapview.locale.name) {
      console.error(response);
      return;
    }

    await listLocales(params, mapview);
  } catch (err) {
    console.error(err);
  } finally {
    params.panel.classList.remove('disabled');
  }
}

/**
@function listLocales

@description
The listlocales method requests an array of userlocales keys and names from the userLocale.list utility method and renders a list of links for these userLocale.
The list includes a delete button for each userLocale, which when clicked will remove the userLocale from the mapview and update the list of userlocales.
*/
async function listLocales(params, mapview) {
  const locales = await mapp.utils.userLocale.list(mapview.locale.workspace);

  if (!locales.length) {
    mapp.utils.render(params.ulLocales, mapp.utils.html`<div>`);
    return;
  }

  const list = locales.map((locale) => {
    const removeBtn = mapp.utils.html`<button
    onclick=${async (e) => await removeLocale(params, mapview, locale.name)}>
      <span class="notranslate material-symbols-outlined">delete</span>`;

    const href = `${mapp.host}?locale=${locale.key}&userlocale=${encodeURIComponent(locale.name)}`;

    return mapp.utils
      .html`<li>${removeBtn}<a href=${href}>${decodeURIComponent(locale.name)}`;
  });

  mapp.utils.render(
    params.ulLocales,
    mapp.utils.html`
    <h3>${mapp.dictionary.user_locale_desc}</h3>
    <ul>${list}`,
  );
}
