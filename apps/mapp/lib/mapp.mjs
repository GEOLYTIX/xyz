/**
## MAPP

The primary module for the MAPP API will import other MAPP modules and assign itself as the `window.mapp{}` object.

The `mapp.mjs` module is used as entry point for the Vite build process to bundle the MAPP API.

The MAPP library requires Openlayers. The mapp module uses the `ol` global if the Openlayers script has been loaded. Otherwise the module imports the `ol` peer dependency and assigns it as the `ol` global. The version is logged. A warning will be issued if Openlayers could not be loaded, or if its version is outdated.

@requires /mapview
@requires /layer
@requires /location
@requires /utils
@requires /dictionary
@requires /dictionaries
@requires /openlayers

@module /
*/

import { dictionaries, dictionary } from './dictionary.mjs';
import hooks from './hooks.mjs';
import layer from './layer/_layer.mjs';
import location from './location/_location.mjs';
import Mapview from './mapview/_mapview.mjs';
import plugins from './plugins/_plugins.mjs';
import utils from './utils/_utils.mjs';

hooks.parse();

globalThis.mapp = {
  dictionaries,
  dictionary,
  hash: 'f44e76f6a0d1d586d6a16fda9c137977f9c45609',
  hooks,
  host: document.head?.dataset?.dir || '',
  language: hooks.current.language || 'en',
  layer,
  location,
  Mapview,
  plugins,
  utils,
  version: '5.1.1',
};

globalThis.ol ??= {};

// The ol peer dependency is only imported without an ol global. Pages which load ol.js as a script keep their Openlayers instance and don't need to resolve the ol modules. The mapp global is assigned before the import, because other module scripts, eg. ui.js, don't wait for a top-level await.
if (!ol.util?.VERSION) {
  try {
    const { default: openlayers } = await import('./openlayers.mjs');

    // The ol.js script may have loaded during the import, eg. with the olScript utility.
    if (!ol.util?.VERSION) globalThis.ol = openlayers;
  } catch (err) {
    console.warn('The ol modules could not be imported.', err);
  }
}

// The current Openlayers [major, minor] version. 07/04/2026
const ol_current = [10, 8];

// The major and minor versions are compared as numbers, a float would read v10.11 as below v10.8.
const [ol_major, ol_minor] = (ol.util?.VERSION || '').split('.').map(Number);

// Check whether Openlayers has been loaded.
if (!ol.util?.VERSION) {
  console.warn(`Openlayers has not been loaded.`);
} else if (
  ol_major < ol_current[0] ||
  (ol_major === ol_current[0] && ol_minor < ol_current[1])
) {
  console.warn(
    `Openlayers v${ol.util?.VERSION} below current v${ol_current.join('.')}.`,
  );
} else {
  console.log(`Openlayers v${ol.util?.VERSION}`);
}

// The @geolytix/mapp package exports the mapp object as default export. The mapp global remains for the MAPP.UI library and the XYZ views.
export default globalThis.mapp;
