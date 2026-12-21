/**
Tests the map display of a browser clustered layer against its style.

The layer configuration is the JSON example of the [Layer cluster](../../../../../knowledge/workspace/layer/cluster.md) knowledge concept, so the concept's guidance on the cluster distance and the cluster style is checked with the render. The example's cluster, style and infoj replace those of the grocery retail_points layer, which queries the same devdb table.
*/
import { describe, expect, it } from 'vitest';
import concept from '../../../../../knowledge/workspace/layer/cluster.md?raw';
import {
  addLayers,
  createMapview,
  getLocale,
  pointerClick,
} from '../../helpers.mjs';

/** The retail_points layer of the first JSON example of the concept. */
const example = JSON.parse(
  concept.split(/^# Examples$/m)[1].match(/```json\n([\s\S]*?)```/)[1],
).locale.layers.retail_points;

/**
Renders the grocery retail_points layer with the cluster, style and infoj of the concept example, at a zoom level of the grocery view, with the highlight interaction.

@param {number} z The zoom level.
@param {Object} [cluster] Cluster keys which override the example.
@param {Object} [style] Style keys which override the example.
*/
async function render(z, cluster = {}, style = {}) {
  const locale = await getLocale('grocery');

  const layer = locale.layers.find((layer) => layer.key === 'retail_points');

  layer.cluster = { ...structuredClone(example.cluster), ...cluster };
  layer.style = { ...structuredClone(example.style), ...style };

  // A cluster of a layer without infoj lists no locations.
  layer.infoj = structuredClone(example.infoj);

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

/** The clusters which share their pixel with another cluster. */
function ambiguous(list) {
  return list.filter(
    ({ feature, hits }) => hits.length !== 1 || hits[0] !== feature,
  );
}

/** The pairs of clusters whose rendered icons overlap. */
function overlapping(list) {
  return list.flatMap((a, i) =>
    list
      .slice(i + 1)
      .filter(
        (b) =>
          Math.hypot(a.pixel[0] - b.pixel[0], a.pixel[1] - b.pixel[1]) <
          a.radius + b.radius,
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

describe('vector cluster display', () => {
  it('configures the example by the concept guidance', () => {
    // The distance is about twice the 24 pixel symbol of the default icon.
    expect(example.cluster.distance).toBeGreaterThanOrEqual(48);
    expect(example.style.default.icon.scale ?? 1).toBe(1);
  });

  // Openlayers draws a cluster at the centre of its features, so two dense clusters can drift into each other. No distance prevents it.
  it.each([8, 9, 10, 11, 12, 13])(
    'selects every cluster at its pixel unless its icon overlaps on zoom %i',
    async (z) => {
      const list = clusters(await render(z));

      expect(list.length).toBeGreaterThan(50);

      const pairs = overlapping(list);

      expect(pairs.length).toBeLessThanOrEqual(list.length / 20);

      // A cluster only shares its pixel with another if their icons overlap.
      const overlaps = new Set(pairs.flat().map(({ feature }) => feature));

      ambiguous(list).forEach(({ feature }) => {
        expect(overlaps.has(feature)).toBe(true);
      });
    },
  );

  it('draws overlapping icons which share their pixel on zoom 9', async () => {
    const list = clusters(await render(9));

    // The concept says icons can overlap, so the distance does not guarantee a selection.
    expect(overlapping(list).length).toBeGreaterThan(0);
    expect(ambiguous(list).length).toBeGreaterThan(0);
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
    expect(ambiguous(list).length).toBeGreaterThan(list.length / 2);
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
