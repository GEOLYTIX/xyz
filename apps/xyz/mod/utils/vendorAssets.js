/**
## /utils/vendorAssets

Views, MAPP, and plugins load third party libraries from public CDNs, eg. cdn.jsdelivr.net or esm.sh. These hosts may be blocked in the network of a client.

The vendorAssets module replaces the CDN URLs in a view with same-origin copies of the libraries if `VENDOR_ASSETS=true` is set in the xyzEnv.

The libraries are built into the /public/vendor directory by the packages/vendor workspace package.

@requires node:fs
@requires node:path
@requires /utils/processEnv

@module /utils/vendorAssets
*/

import { readFileSync } from 'node:fs';
import { join } from 'node:path';

let vendorURLs;

/**
@function vendorAssets

@description
Script and stylesheet URLs in the view string are replaced directly.

An import map is added to the head of the view for the libraries which are imported at runtime by MAPP or plugins. The import map must precede any module script. It applies to static and dynamic imports in any module, regardless of where the importing module is loaded from. A plugin does not need to be modified for its imports to be redirected.

URLs which are not in the manifest are not modified.

@param {string} view The view HTML string.
@returns {string} The view HTML string.
*/
export default function vendorAssets(view) {
  if (xyzEnv.VENDOR_ASSETS !== 'true') return view;

  vendorURLs ??= readManifest();

  if (!vendorURLs) return view;

  // Match quoted URLs, eg. src or href attributes.
  view = view.replace(/(["'])(https:\/\/[^"'\s]+)\1/g, (matched, quote, url) =>
    Object.hasOwn(vendorURLs, url)
      ? `${quote}${vendorURLs[url]}${quote}`
      : matched,
  );

  const importMap = `<script type="importmap">${JSON.stringify({ imports: vendorURLs })}</script>`;

  return view.replace(/<head(\s[^>]*)?>/i, (head) => `${head}\n${importMap}`);
}

/**
@function readManifest

@description
Reads the manifest of the packages/vendor build. A missing manifest must not prevent the view from being sent.

@returns {Object|undefined} The same-origin path for each third party URL.
*/
function readManifest() {
  try {
    const manifest = JSON.parse(
      readFileSync(
        join(xyzEnv.XYZ_CWD || process.cwd(), 'public/vendor/manifest.json'),
        'utf8',
      ),
    );

    return Object.fromEntries(
      Object.entries(manifest).map(([url, path]) => [
        url,
        `${xyzEnv.DIR || ''}/public/vendor/${path}`,
      ]),
    );
  } catch (err) {
    console.error(
      `VENDOR_ASSETS requires a build of @geolytix/xyz-vendor: ${err.message}`,
    );
  }
}
