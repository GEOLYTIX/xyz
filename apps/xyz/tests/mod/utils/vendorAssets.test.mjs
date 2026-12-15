import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const OL = 'https://cdn.jsdelivr.net/npm/ol@v10.8.0/dist/ol.js';
const CHART = 'https://esm.sh/chart.js@4.5.1/auto';

const view = `<html><head data-dir="/geo"><script src="${OL}"></script>
<script src='https://example.com/other.js'></script></head></html>`;

describe('utils/vendorAssets', () => {
  let cwd;
  let vendorAssets;

  beforeEach(async () => {
    cwd = mkdtempSync(join(tmpdir(), 'vendor-'));
    mkdirSync(join(cwd, 'public/vendor'), { recursive: true });
    writeFileSync(
      join(cwd, 'public/vendor/manifest.json'),
      JSON.stringify({ [CHART]: 'esm/chart-hash.js', [OL]: 'ol@10.8.0/ol.js' }),
    );

    globalThis.xyzEnv = { DIR: '/geo', VENDOR_ASSETS: 'true', XYZ_CWD: cwd };

    // The manifest is cached in the module.
    vi.resetModules();
    ({ default: vendorAssets } = await import(
      '@geolytix/xyz-app/mod/utils/vendorAssets.js'
    ));
  });

  afterEach(() => {
    vi.restoreAllMocks();
    rmSync(cwd, { force: true, recursive: true });
  });

  it('does not modify the view unless configured', () => {
    delete globalThis.xyzEnv.VENDOR_ASSETS;
    expect(vendorAssets(view)).toBe(view);
  });

  it('replaces URLs in the manifest only', () => {
    const html = vendorAssets(view);

    expect(html).toContain('<script src="/geo/public/vendor/ol@10.8.0/ol.js">');
    expect(html).toContain("<script src='https://example.com/other.js'>");
  });

  it('adds an import map before any script in the head', () => {
    const html = vendorAssets(view);
    const [, json] = html.match(
      /<head data-dir="\/geo">\s*<script type="importmap">(.*?)<\/script>/,
    );

    expect(JSON.parse(json).imports).toEqual({
      [CHART]: '/geo/public/vendor/esm/chart-hash.js',
      [OL]: '/geo/public/vendor/ol@10.8.0/ol.js',
    });
  });

  it('returns the view if the vendor build is missing', () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});

    rmSync(join(cwd, 'public/vendor/manifest.json'));

    expect(vendorAssets(view)).toBe(view);
    expect(error).toHaveBeenCalledOnce();
  });
});
