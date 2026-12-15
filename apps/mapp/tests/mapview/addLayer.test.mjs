import { describe, expect, it, vi } from 'vitest';
import { createMapview, getLocale } from '../helpers.mjs';

/**
Returns a tiles layer which is not displayed and doesn't request any tiles.
*/
function tilesLayer(key) {
  return {
    key,
    format: 'tiles',
    URI: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
    display: false,
  };
}

async function mapview() {
  const locale = await getLocale('smoke');

  return await createMapview(locale, { lat: 48, lng: 5, z: 4 });
}

describe('mapview addLayer', () => {
  // The ol-mapbox-style script is loaded from a CDN which may be blocked, eg. by a client network or the CSP.
  it('logs a layer which fails to decorate and adds the following layers', async () => {
    const view = await mapview();

    const error = vi.spyOn(console, 'error').mockImplementation(() => {});

    const scriptError = new Event('error');

    vi.spyOn(mapp.utils, 'scriptElement').mockRejectedValue(scriptError);

    const layers = await view.addLayer([
      tilesLayer('before'),
      {
        key: 'basemap',
        format: 'mapboxStyle',
        style: { URL: 'mapbox://styles/mapbox/light-v11' },
      },
      tilesLayer('after'),
    ]);

    expect(layers.map((layer) => layer.key)).toEqual([
      'before',
      'basemap',
      'after',
    ]);

    expect(view.layers.before.L).toBeInstanceOf(ol.layer.Tile);
    expect(view.layers.basemap).toBeUndefined();
    expect(view.layers.after.L).toBeInstanceOf(ol.layer.Tile);

    expect(error).toHaveBeenCalledWith(
      'Layer: basemap failed to decorate.',
      scriptError,
    );
  });
});
