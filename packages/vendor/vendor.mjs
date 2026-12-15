/**
The third party URLs which are served from public/vendor.

Each URL must be spelled as it is requested by a view, MAPP, or a plugin. A URL which is not listed is still requested from the CDN. The version of a package is pinned in the package.json.

- modules: ES modules, bundled from the npm package. The modules share chunks, eg. the chart.js plugins register with the same chart.js.
- files: Classic scripts and stylesheets, copied unchanged so that integrity hashes in a view remain valid. Relative assets of a stylesheet are copied with it.

The path of a file must change with its content, since the files are cached as immutable.
*/

/** @type {Object<string, string>} URL to module specifier. */
export const modules = {
  // MAPP and MAPP.UI [esmImport]
  'https://esm.sh/convert@4': 'convert',
  'https://esm.sh/h3-js@4.4.0': 'h3-js',
  'https://esm.sh/maplibre-gl@5.23.0': 'maplibre-gl',
  'https://esm.sh/proj4@2.9.0': 'proj4',
  'https://esm.sh/simple-statistics@7.8.8': 'simple-statistics',
  'https://esm.sh/vanilla-jsoneditor@3.3.1': 'vanilla-jsoneditor',

  // xyz_plugins
  'https://esm.sh/@googlemaps/js-api-loader@v1.16.10':
    '@googlemaps/js-api-loader',
  'https://esm.sh/chart.js@4.5.1/auto': 'chart.js/auto',
  'https://esm.sh/chartjs-plugin-annotation@3.1.0?deps=chart.js@4.5.1':
    'chartjs-plugin-annotation',
  'https://esm.sh/chartjs-plugin-datalabels@2.2.0?deps=chart.js@4.5.1':
    'chartjs-plugin-datalabels',
  'https://esm.sh/chartjs-plugin-zoom@2.2.0?deps=chart.js@4.5.1':
    'chartjs-plugin-zoom',
  'https://esm.sh/h3-js': 'h3-js',
  'https://esm.sh/modern-screenshot@4.7.0': 'modern-screenshot',
  'https://esm.sh/posthog-js@1.415.3': 'posthog-js',
  'https://esm.sh/tabulator-tables@6.7.1': 'tabulator-tables',

  // xyz_resources/common
  'https://cdn.jsdelivr.net/gh/lit/dist@2/core/lit-core.min.js': 'lit',
  'https://unpkg.com/lit-html@2.8.0/directives/unsafe-html.js':
    'lit-html/directives/unsafe-html.js',
};

const ol = { file: 'ol/dist/ol.js', path: 'ol@10.8.0/ol.js' };

/** @type {Object<string, {file: string, path: string}>} URL to file in an npm package [or this package], and path in public/vendor. */
export const files = {
  // Views, and the olScript utility.
  'https://cdn.jsdelivr.net/npm/ol@v10.8.0/dist/ol.js': ol,
  'https://cdn.jsdelivr.net/npm/ol@v10.8/dist/ol.js': ol,

  // Layer formats
  'https://cdn.jsdelivr.net/npm/@mapbox/mapbox-gl-rtl-text@0.3.0/dist/mapbox-gl-rtl-text.min.js':
    {
      file: '@mapbox/mapbox-gl-rtl-text/dist/mapbox-gl-rtl-text.js',
      path: 'mapbox-gl-rtl-text@0.3.0/mapbox-gl-rtl-text.js',
    },
  'https://cdn.jsdelivr.net/npm/ol-mapbox-style@13.4.0/dist/olms.js': {
    file: 'ol-mapbox-style/dist/olms.js',
    path: 'ol-mapbox-style@13.4.0/olms.js',
  },

  // User administration view
  'https://cdn.jsdelivr.net/npm/tabulator-tables@6.3.1/dist/css/tabulator.min.css':
    {
      file: 'tabulator-tables-6.3.1/dist/css/tabulator.min.css',
      path: 'tabulator-tables@6.3.1/tabulator.min.css',
    },
  'https://cdn.jsdelivr.net/npm/tabulator-tables@6.3.1/dist/js/tabulator.min.js':
    {
      file: 'tabulator-tables-6.3.1/dist/js/tabulator.min.js',
      path: 'tabulator-tables@6.3.1/tabulator.min.js',
    },

  // Tabulator plugin
  'https://unpkg.com/tabulator-tables@6.7.1/dist/css/tabulator_simple.min.css':
    {
      file: 'tabulator-tables/dist/css/tabulator_simple.min.css',
      path: 'tabulator-tables@6.7.1/tabulator_simple.min.css',
    },

  // Fonts
  'https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined:opsz,wght,FILL,GRAD@24,300,0,0':
    {
      file: './src/material-symbols.css',
      path: 'fonts/material-symbols@1/symbols.css',
    },
  'https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined:opsz,wght,FILL,GRAD@20..48,100..700,0..1,-50..200':
    {
      file: './src/material-symbols.css',
      path: 'fonts/material-symbols@1/symbols.css',
    },
  'https://fonts.googleapis.com/css?family=Fira+Sans+Extra+Condensed:700': {
    file: '@fontsource/fira-sans-extra-condensed/700.css',
    path: 'fonts/fira-sans-extra-condensed@5.2.7/700.css',
  },
};
