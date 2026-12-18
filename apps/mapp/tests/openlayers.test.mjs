/**
The setup loads the `ol/dist/ol.js` script before the MAPP library, so the tests can compare the namespace of the openlayers module with the `ol` global. The package test covers the import without an `ol` global.
*/

import { describe, expect, it } from 'vitest';
import openlayers from '../lib/openlayers.mjs';

const isObject = (value) =>
  value !== null && ['function', 'object'].includes(typeof value);

// Returns the paths of the global which are missing or have another type in the namespace.
function differences(global, namespace, path = 'ol', visited = new Set()) {
  if (visited.has(global)) return [];
  visited.add(global);

  return Object.keys(global).flatMap((key) => {
    const keyPath = `${path}.${key}`;

    if (typeof global[key] !== typeof namespace[key]) return [keyPath];

    return isObject(global[key])
      ? differences(global[key], namespace[key], keyPath, visited)
      : [];
  });
}

describe('openlayers', () => {
  it('has every class, method and property of the ol global', () => {
    // The module is outdated if a path is listed. Run pnpm --filter=@geolytix/mapp openlayers.
    expect(differences(ol, openlayers)).toEqual([]);
    expect(openlayers.util.VERSION).toBe(ol.util.VERSION);
  });

  it('assigns named exports to their class', () => {
    const polygon = openlayers.geom.Polygon.fromExtent([0, 0, 1, 1]);

    expect(polygon).toBeInstanceOf(openlayers.geom.Polygon);
    expect(polygon.getArea()).toBe(1);
  });

  it('does not replace an ol global loaded before the MAPP library', () => {
    // The script and the modules are different Openlayers instances.
    expect(ol.Map).not.toBe(openlayers.Map);
    expect(ol.source.Vector).not.toBe(openlayers.source.Vector);
  });
});
