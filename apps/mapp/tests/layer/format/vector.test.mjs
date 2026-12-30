import { describe, expect, it, vi } from 'vitest';
import { addLayers, createMapview, getLocale } from '../../helpers.mjs';

describe('vector cluster', () => {
  it('clusters the grocery retail points in the viewport', async () => {
    const locale = await getLocale('grocery');

    const mapview = await createMapview(locale, locale.view);

    await addLayers(mapview);

    const layer = mapview.layers.retail_points;

    expect(layer.L.getSource()).toBeInstanceOf(ol.source.Cluster);

    const clusters = layer.cluster.source.getFeatures();

    const count = clusters.reduce((n, F) => n + F.get('features').length, 0);

    // Every source feature is in one cluster.
    expect(count).toBe(layer.source.getFeatures().length);
    expect(clusters.length).toBeLessThan(count);
    expect(layer.cluster.max_size).toBeGreaterThan(1);
  });

  // V8 throws a RangeError for a spread of more than ~125k arguments into Math.max.
  it('assigns the max_size for more cluster features than the spread limit', async () => {
    const locale = await getLocale('grocery');

    const mapview = await createMapview(locale, locale.view);

    await addLayers(mapview);

    const layer = mapview.layers.retail_points;

    // At a small resolution every point is its own cluster.
    layer.cluster.source.resolution = 0.001;

    const features = [];

    for (let i = 0; i < 130000; i++) {
      features.push(
        new ol.Feature({
          geometry: new ol.geom.Point([
            (i % 400) * 100,
            Math.floor(i / 400) * 100,
          ]),
          id: i,
          retailer: 'Aldi',
        }),
      );
    }

    // A second feature at the first coordinate makes the largest cluster.
    features.push(
      new ol.Feature({
        geometry: new ol.geom.Point([0, 0]),
        id: 130000,
        retailer: 'Aldi',
      }),
    );

    layer.source.clear(true);

    // Adding the features refreshes the cluster source.
    expect(() => layer.source.addFeatures(features)).not.toThrow();

    expect(layer.cluster.source.getFeatures().length).toBe(130000);
    expect(layer.cluster.max_size).toBe(2);
  });

  it('ignores an empty cluster feature for the max_size', async () => {
    const locale = await getLocale('grocery');

    const mapview = await createMapview(locale, locale.view);

    await addLayers(mapview);

    const layer = mapview.layers.retail_points;

    const max_size = layer.cluster.max_size;

    const error = vi.spyOn(console, 'error').mockImplementation(() => {});

    layer.cluster.source.addFeature(new ol.Feature({ features: [] }));

    expect(error).toHaveBeenCalledWith('Empty cluster feature detected.');
    expect(layer.cluster.max_size).toBe(max_size);
  });

  // The cluster concept configures resolution on a wkt, geojson or vector layer.
  it.each(['wkt', 'geojson', 'vector'])(
    'parses the database cluster response of a %s layer',
    async (format) => {
      const locale = await getLocale('grocery');

      const mapview = await createMapview(locale, locale.view);

      const [layer] = await mapview.addLayer({
        key: `database_clusters_${format}`,
        display: false,
        format,
        table: 'geodata.uk_glx_open_retail_points',
        geom: 'geom_3857',
        srid: '3857',
        qID: 'id',
        cluster: { resolution: 0.1 },
      });

      expect(layer.format).toBe('cluster');
      expect(layer.cluster.featureFormat).toBe('cluster');

      // Inline features and entry data have the configured format.
      expect(layer.featureFormat).toBe(format);

      // The rows of the cluster query template: coordinates, count and id.
      const xhr = vi.spyOn(mapp.utils, 'xhr').mockResolvedValue([
        [[-11000, 6709000], 5, '1'],
        [[-10000, 6708000], 1, '2'],
      ]);

      try {
        layer.reload();

        await vi.waitFor(() => expect(layer.cluster.max_size).toBe(5));
      } finally {
        xhr.mockRestore();
      }

      const features = layer.L.getSource().getFeatures();

      expect(features.map((F) => F.get('count'))).toEqual([5, 1]);
      expect(features[0].getGeometry().getCoordinates()).toEqual([
        -11000, 6709000,
      ]);
    },
  );

  it('reads the inline GeoJSON features of a database cluster layer with its format', async () => {
    const locale = await getLocale('grocery');

    const mapview = await createMapview(locale, locale.view);

    const [layer] = await mapview.addLayer({
      key: 'database_clusters_inline',
      display: false,
      format: 'geojson',
      srid: '3857',
      qID: 'id',
      cluster: { resolution: 0.1 },
      features: [
        {
          type: 'Feature',
          id: 1,
          geometry: { type: 'Point', coordinates: [-11000, 6709000] },
          properties: {},
        },
      ],
    });

    await vi.waitFor(() => expect(layer.Features).toHaveLength(1));

    expect(layer.Features[0].getGeometry().getCoordinates()).toEqual([
      -11000, 6709000,
    ]);
  });

  it('keeps a configured featureFormat of a database cluster layer', async () => {
    const locale = await getLocale('grocery');

    const mapview = await createMapview(locale, locale.view);

    const [layer] = await mapview.addLayer({
      key: 'database_clusters_feature_format',
      display: false,
      format: 'wkt',
      featureFormat: 'wkt_properties',
      table: 'geodata.uk_glx_open_retail_points',
      geom: 'geom_3857',
      srid: '3857',
      qID: 'id',
      cluster: { resolution: 0.1 },
    });

    expect(layer.featureFormat).toBe('wkt_properties');
    expect(layer.cluster.featureFormat).toBe('wkt_properties');
  });
});
