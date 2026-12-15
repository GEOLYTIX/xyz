/**
The build script writes the libraries in vendor.mjs to public/vendor, with a manifest.json which maps each third party URL to a path in the directory.

The paths are versioned or hashed, so the files can be cached as immutable.

@example
pnpm build --filter=@geolytix/xyz-vendor
*/

import {
  cpSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';
import { files, modules } from './vendor.mjs';

const root = dirname(fileURLToPath(import.meta.url));
const outDir = join(root, '../../public/vendor');
const require = createRequire(import.meta.url);

// CommonJS packages have no static export names. The names are required for the named imports of the module.
const namedExports = {
  'maplibre-gl': ['Map', 'setRTLTextPlugin'],
};

rmSync(outDir, { force: true, recursive: true });
mkdirSync(outDir, { recursive: true });

const manifest = {};

await buildModules();

copyFiles();

writeFileSync(
  join(outDir, 'manifest.json'),
  `${JSON.stringify(manifest, null, 2)}\n`,
);

console.log(
  `${Object.keys(manifest).length} third party URLs mapped to public/vendor.`,
);

/**
Bundles the modules in a single build with an entry for each specifier.
*/
async function buildModules() {
  const specifiers = [...new Set(Object.values(modules))];
  const prefix = 'virtual:vendor/';

  const { output } = await build({
    build: {
      copyPublicDir: false,
      emptyOutDir: false,
      minify: 'oxc',
      modulePreload: false,
      outDir: join(outDir, 'esm'),
      // The largest libraries are only requested by the features which need them.
      chunkSizeWarningLimit: 1500,
      rolldownOptions: {
        // The entries fall back to the namespace for modules without a default export.
        checks: { importIsUndefined: false },
        input: Object.fromEntries(
          specifiers.map((id) => [entryName(id), prefix + id]),
        ),
        output: {
          chunkFileNames: 'chunk-[hash].js',
          entryFileNames: '[name]-[hash].js',
          format: 'es',
          minify: true,
        },
        preserveEntrySignatures: 'strict',
      },
      target: 'es2022',
    },
    configFile: false,
    define: { 'process.env.NODE_ENV': '"production"' },
    logLevel: 'warn',
    plugins: [
      {
        load: (id) =>
          id.startsWith(`\0${prefix}`)
            ? entryCode(id.slice(prefix.length + 1))
            : undefined,
        name: 'vendor-entries',
        resolveId(id, importer) {
          if (id.startsWith(prefix)) return `\0${id}`;
          // Virtual entries have no directory to resolve packages from.
          if (importer?.startsWith(`\0${prefix}`)) {
            return this.resolve(id, join(root, 'build.mjs'), {
              skipSelf: true,
            });
          }
        },
      },
    ],
    root,
  });

  for (const [url, specifier] of Object.entries(modules)) {
    const chunk = output.find(
      (c) => c.isEntry && c.name === entryName(specifier),
    );
    manifest[url] = `esm/${chunk.fileName}`;
  }
}

function entryName(specifier) {
  return specifier
    .replace(/\.js$/, '')
    .replace(/[^a-z0-9.-]+/gi, '-')
    .replace(/^-/, '');
}

/**
The entry re-exports the module like esm.sh does. The default export is the module default, or the namespace if there is none.
*/
function entryCode(specifier) {
  const id = JSON.stringify(specifier);

  if (namedExports[specifier]) {
    return `import mod from ${id};
      export default mod;
      export const { ${namedExports[specifier].join(', ')} } = mod;`;
  }

  return `import * as ns from ${id};
    export * from ${id};
    export default ns['default'] ?? ns;`;
}

/**
Copies the files unchanged, with the relative assets [fonts] of a stylesheet.
*/
function copyFiles() {
  for (const [url, { file, path }] of Object.entries(files)) {
    const src = file.startsWith('.') ? join(root, file) : packageFile(file);
    const dest = join(outDir, path);

    cpSync(src, dest);

    if (file.endsWith('.css')) {
      const css = readFileSync(src, 'utf8');

      for (const [, asset] of css.matchAll(/url\(['"]?(\.\/[^'")]+)/g)) {
        cpSync(join(dirname(src), asset), join(dirname(dest), asset));
      }
    }

    manifest[url] = path;
  }
}

/**
Returns the path of a file in a package directory. The file may not be exported by the package.
*/
function packageFile(file) {
  const [, name, rest] = file.match(/^((?:@[^/]+\/)?[^/]+)\/(.+)$/);

  const dir = require.resolve
    .paths(name)
    .map((path) => join(path, name))
    .find((path) => path.startsWith(root));

  return join(dir, rest);
}
