/**
Tests the map display of a browser clustered layer against its style.

The layer configuration is the JSON example of the [Layer cluster](../../../../../knowledge/workspace/layer/cluster.md) knowledge concept, so the concept's guidance on the cluster distance and the cluster style is checked with the render. The example replaces the retail_points layer of the grocery test locale. The XYZ API reads the table, geom and srid of the grocery layer, which match the example; the query params, eg. params.viewport, are the example's.

The measurements are taken in the grocery view, centred on lat 51.48564, lng -0.09938 (south London), at zoom levels 8 to 13 of the default test map size.
*/
import { describe, expect, it } from 'vitest';
import concept from '../../../../../knowledge/workspace/layer/cluster.md?raw';
import {
  addLayers,
  createMapview,
  getLocale,
  pointerClick,
} from '../../helpers.mjs';

/** The retail_points layer of the first JSON example of the concept. A Windows checkout may have CRLF line endings. */
const example = JSON.parse(
  concept
    .replace(/\r\n/g, '\n')
    .split(/^# Examples$/m)[1]
    .match(/```json\n([\s\S]*?)```/)[1],
).locale.layers.retail_points;

/**
Renders the concept example as the grocery retail_points layer, at a zoom level of the grocery view, with the highlight interaction.

@param {number} z The zoom level.
@param {Object} [cluster] Cluster keys which override the example.
@param {Object} [style] Style keys which override the example.
*/
async function render(z, cluster = {}, style = {}) {
  const locale = await getLocale('grocery');

  const config = structuredClone(example);

  config.cluster = { ...config.cluster, ...cluster };
  config.style = { ...config.style, ...style };

  locale.layers = locale.layers.map((layer) =>
    layer.key === 'retail_points' ? { key: layer.key, ...config } : layer,
  );

  const mapview = await createMapview(locale, { ...locale.view, z });

  await addLayers(mapview);

  mapview.interactions.highlight();

  return { mapview, layer: mapview.layers.retail_points };
}

/**
Returns the cluster features with their map pixel, rendered icon scale and radius, and the features the highlight interaction finds at that pixel.
*/
function clusters({ mapview, layer }) {
  const resolution = mapview.Map.getView().getResolution();

  const style = layer.L.getStyleFunction();

  return layer.cluster.source.getFeatures().map((feature) => {
    const pixel = mapview.Map.getPixelFromCoordinate(
      feature.getGeometry().getCoordinates(),
    );

    const image = [style(feature, resolution)].flat()[0].getImage();

    return {
      feature,
      size: feature.get('features').length,
      pixel,
      scale: image.getScale(),
      // Half the rendered icon, the image size by its scale.
      radius: (Math.max(...image.getSize()) * image.getScale()) / 2,
      // The highlight interaction finds the features in its hit tolerance.
      hits: mapview.Map.getFeaturesAtPixel(pixel, {
        hitTolerance: mapview.interaction.hitTolerance,
        layerFilter: (L) => L === layer.L,
      }),
    };
  });
}

/** The pairs of clusters which share a pixel: a click on the pixel of one also hits the other. */
function sharingPixel(list) {
  return list.flatMap((a, i) =>
    list
      .slice(i + 1)
      .filter((b) => a.hits.includes(b.feature) || b.hits.includes(a.feature))
      .map((b) => [a, b]),
  );
}

/** The distinct clusters of some pairs. */
function affected(pairs) {
  return new Set(pairs.flat().map(({ feature }) => feature));
}

/**
The pairs of clusters whose rendered icons mostly overlap: by more than half the diameter of the smaller icon. Icons have irregular shapes, so an overlap at their edges does not hide one.
*/
function mostlyOverlapping(list) {
  return list.flatMap((a, i) =>
    list
      .slice(i + 1)
      .filter(
        (b) =>
          a.radius +
            b.radius -
            Math.hypot(a.pixel[0] - b.pixel[0], a.pixel[1] - b.pixel[1]) >
          Math.min(a.radius, b.radius),
      )
      .map((b) => [a, b]),
  );
}

/** The smallest pixel distance between two clusters. */
function closest(list) {
  let min = Infinity;

  list.forEach(({ pixel }, i) => {
    list.slice(i + 1).forEach((other) => {
      min = Math.min(
        min,
        Math.hypot(pixel[0] - other.pixel[0], pixel[1] - other.pixel[1]),
      );
    });
  });

  return min;
}

/** The pairs as sorted keys of their features, to compare two sets of pairs. */
function pairKeys(pairs) {
  return pairs
    .map((pair) =>
      pair
        .map(({ feature }) => ol.util.getUid(feature))
        .sort()
        .join(),
    )
    .sort();
}

describe('vector cluster display', () => {
  it('configures the example by the concept guidance', () => {
    // The distance is about twice the 24 pixel symbol of the default icon.
    expect(example.cluster.distance).toBeGreaterThanOrEqual(48);
    expect(example.style.default.icon.scale ?? 1).toBe(1);
  });

  // Openlayers draws a cluster at the centre of its features, so two dense clusters can drift into each other. No distance prevents it.
  it.each([8, 9, 10, 11, 12, 13])(
    'selects every cluster at its pixel unless its icon mostly overlaps another on zoom %i',
    async (z) => {
      const list = clusters(await render(z));

      expect(list.length).toBeGreaterThan(50);

      // A click on the pixel of a cluster hits the cluster.
      list.forEach(({ feature, hits }) => {
        expect(hits).toContain(feature);
      });

      const overlapping = mostlyOverlapping(list);

      // An overlap at the edges of the icons does not hide a cluster from a click. Only the icons which mostly overlap share their pixel.
      expect(pairKeys(sharingPixel(list))).toEqual(pairKeys(overlapping));

      // One pair on zoom 9, 2 of 104 clusters, and none on another zoom.
      expect(overlapping).toHaveLength(z === 9 ? 1 : 0);
    },
  );

  it('draws more icons which share their pixel with a smaller distance', async () => {
    const example = clusters(await render(8));

    const list = clusters(await render(8, { distance: 25 }));

    const overlapping = affected(mostlyOverlapping(list));
    const sharing = affected(sharingPixel(list));

    expect(overlapping.size).toBeGreaterThan(list.length / 100);
    expect(sharing.size).toBeGreaterThan(list.length / 100);

    // An edge overlap within the hit tolerance can also share a pixel.
    expect(sharing.size).toBeGreaterThanOrEqual(overlapping.size);

    expect(mostlyOverlapping(example)).toHaveLength(0);
    expect(sharingPixel(example)).toHaveLength(0);
  });

  it('does not keep clusters the distance apart', async () => {
    const view = await render(13, { distance: 25 });

    // A cluster is drawn at the centre of its features.
    expect(closest(clusters(view))).toBeLessThan(25);
  });

  it('draws overlapping clusters which can not be selected with a 1 pixel distance', async () => {
    const view = await render(13, { distance: 1 });

    const list = clusters(view);

    const example = clusters(await render(13));

    // Nearly every store is drawn as its own icon.
    expect(list.length).toBeGreaterThan(4 * example.length);
    expect(affected(mostlyOverlapping(list)).size).toBeGreaterThan(
      list.length / 10,
    );
    expect(affected(sharingPixel(list)).size).toBeGreaterThan(list.length / 2);
  });

  it('draws locations with the default icon and grows clusters by the clusterScale', async () => {
    const view = await render(10);

    const list = clusters(view);

    const max_size = view.layer.cluster.max_size;

    const { clusterScale } = view.layer.style.cluster;

    list.forEach(({ size, scale }) => {
      // A single location is not a cluster feature.
      const expected = size === 1 ? 1 : 1 + (clusterScale / max_size) * size;

      expect(scale).toBeCloseTo(expected);
    });

    // The largest cluster is drawn at 1 + clusterScale.
    expect(Math.max(...list.map(({ scale }) => scale))).toBeCloseTo(
      1 + clusterScale,
    );
  });

  // ln(1) is 0, which the icon style treats as a cluster scale of 1.
  it('draws clusters at the location scale with logScale and the default clusterScale', async () => {
    const view = await render(
      10,
      {},
      {
        cluster: { ...example.style.cluster, clusterScale: 1, logScale: true },
      },
    );

    const list = clusters(view);

    expect(Math.max(...list.map(({ size }) => size))).toBeGreaterThan(1);

    list.forEach(({ scale }) => {
      expect(scale).toBeCloseTo(1);
    });
  });

  it('draws small clusters smaller than a location with logScale', async () => {
    const view = await render(
      10,
      {},
      {
        cluster: { ...example.style.cluster, clusterScale: 3, logScale: true },
      },
    );

    const list = clusters(view).filter(({ size }) => size > 1);

    const max_size = view.layer.cluster.max_size;

    list.forEach(({ size, scale }) => {
      expect(scale).toBeCloseTo(
        (Math.log(3) / Math.log(max_size)) * Math.log(size),
      );
    });

    // The largest cluster is drawn at ln(clusterScale), a cluster of 2 below 1.
    expect(Math.max(...list.map(({ scale }) => scale))).toBeCloseTo(
      Math.log(3),
    );
    expect(list.find(({ size }) => size === 2).scale).toBeLessThan(1);
  });

  it('lists the locations of a cluster for a click on the cluster', async () => {
    const view = await render(13);

    const largest = clusters(view).sort((a, b) => b.size - a.size)[0];

    pointerClick(view.mapview, largest.pixel);

    const items =
      view.mapview.Map.getTargetElement().querySelectorAll('ul.list > li');

    expect(items.length).toBe(largest.size);

    // The cluster label names the locations.
    const names = largest.feature
      .get('features')
      .map((F) => F.get(example.cluster.label));

    expect([...items].map((li) => li.textContent)).toEqual(names);
  });
});
