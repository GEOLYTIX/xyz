/**
The openlayersModule script writes `lib/openlayers.mjs` from the modules of the installed `ol` package.

Run the script after the `ol` version in the pnpm catalog has changed. The openlayers module test fails if a class or method of the `ol/dist/ol.js` global is missing.

@example
pnpm --filter=@geolytix/mapp openlayers
*/

import { readdirSync, realpathSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { run } from './run.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const olDir = realpathSync(join(root, 'node_modules/ol'));

// The worker modules are inlined strings, and index.js only exports the top level classes again.
const skip = new Set(['dist', 'index.js', 'node_modules', 'worker']);

function modulePaths(dir = '') {
  return readdirSync(join(olDir, dir), { withFileTypes: true })
    .filter((entry) => !skip.has(entry.name))
    .flatMap((entry) => {
      if (entry.isDirectory()) return modulePaths(`${dir}${entry.name}/`);

      return entry.name.endsWith('.js')
        ? [`${dir}${entry.name.slice(0, -3)}`]
        : [];
    });
}

// A parent path sorts before its children, eg. format before format/GeoJSON.
const paths = modulePaths().sort();

const identifier = (path) => `$${path.replaceAll('/', '$')}`;

const imports = paths.map(
  (path) => `import * as ${identifier(path)} from 'ol/${path}.js';`,
);

const entries = paths.map((path) => `  '${path}': ${identifier(path)},`);

const file = join(root, 'lib/openlayers.mjs');

writeFileSync(
  file,
  `/**
## /openlayers

The module imports the modules of the \`ol\` peer dependency, and exports a namespace with the same shape as the \`ol\` global from \`ol/dist/ol.js\`.

The mapp module only imports the openlayers module if the \`ol\` global has not been loaded. The \`ol\` modules are external to the build. They are resolved by the bundler or the import map of the site.

This file is written by scripts/openlayersModule.mjs. Do not edit it.

@requires /utils/olNamespace

@module /openlayers
*/

${imports.join('\n')}
import olNamespace from './utils/olNamespace.mjs';

export default olNamespace({
${entries.join('\n')}
});
`,
);

run('pnpm', ['exec', 'biome', 'check', '--write', 'lib/openlayers.mjs'], {
  cwd: root,
});

console.log(`${paths.length} ol modules written to lib/openlayers.mjs`);
