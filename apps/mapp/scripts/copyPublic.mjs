/**
The copyPublic script copies the MAPP bundle, the openlayers module, their sourcemaps and the css from the dist directory into the public directory of the repository root.

The dist directory is the content of the @geolytix/mapp npm package. The XYZ views load the bundle from public/js/lib/mapp.js and the css from public/css/mapp.css.

The script also copies the Openlayers script ol/dist/ol.js of the ol dev dependency and its sourcemap into public/js/lib. The default view loads Openlayers from its own host, so the view does not require access to a CDN. The ol.js script is not part of the npm package.

The script runs as the last step of the package build.

@example
pnpm build --filter=@geolytix/mapp
*/

import { copyFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const dist = new URL('../dist/', import.meta.url);
const pub = new URL('../../../public/', import.meta.url);

const olScript = new URL(import.meta.resolve('ol/dist/ol.js'));

const files = [
  ['mapp.js', 'js/lib/mapp.js'],
  ['mapp.js.map', 'js/lib/mapp.js.map'],
  ['openlayers.js', 'js/lib/openlayers.js'],
  ['openlayers.js.map', 'js/lib/openlayers.js.map'],
  ['mapp.css', 'css/mapp.css'],
];

mkdirSync(new URL('js/lib/', pub), { recursive: true });
mkdirSync(new URL('css/', pub), { recursive: true });

for (const [from, to] of files) {
  copyFileSync(
    fileURLToPath(new URL(from, dist)),
    fileURLToPath(new URL(to, pub)),
  );
}

for (const [from, to] of [
  ['ol.js', 'js/lib/ol.js'],
  ['ol.js.map', 'js/lib/ol.js.map'],
]) {
  copyFileSync(
    fileURLToPath(new URL(from, olScript)),
    fileURLToPath(new URL(to, pub)),
  );
}
