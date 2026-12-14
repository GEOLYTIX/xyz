/**
## /mapview/interactions/modify

The module exports the modify interaction method which is bound to a mapview in the [decorator]{@link module:/mapview~decorate} method.

@requires /dictionary
@requires /mapview/contextMenu
@requires /mapview/interactions/finish
@module /mapview/interactions/modify
*/

import contextMenu from '../contextMenu.mjs';
import finishCurrent from './finish.mjs';

/**
@function modify
Defines the behaviour for a modification interaction performed on the map.

@param {Object} params Extra parameters for the mapview.interaction.
@param {mapview} mapview The mapview object to which the interaction will be added.
*/
export default function modify(params, mapview = this) {
  // Finish the current interaction and any interaction started by its callback.
  // The current interaction must not be overwritten if it could not be finished.
  if (!finishCurrent(mapview, () => modify(params, mapview))) return;

  const interaction = {
    // The delete vertex popup acts on its own interaction.
    deleteCondition: (e) => deleteCondition(e, interaction, mapview),

    // The finish method acts on its own interaction, which may no longer be the current mapview.interaction.
    finish: (feature) => finish(feature, interaction, mapview),

    format: new ol.format.GeoJSON(),

    // The getFeature method reads the feature of its own interaction.
    getFeature: () => getFeature(interaction, mapview),

    Layer: new ol.layer.Vector({
      zIndex: Infinity,
    }),

    // The context menu acts on its own interaction.
    modifyend: (e) => contextMenu.modify.call(mapview, e, interaction),

    Style: [
      new ol.style.Style({
        image: new ol.style.Circle({
          radius: 5,
          stroke: new ol.style.Stroke({
            color: '#3399CC',
            width: 1.25,
          }),
        }),
        stroke: new ol.style.Stroke({
          color: '#3399CC',
          width: 1.25,
        }),
      }),
      new ol.style.Style({
        geometry: mapp.utils.verticeGeoms,
        image: new ol.style.Circle({
          fill: new ol.style.Fill({
            color: '#eee',
          }),
          radius: 5,
          stroke: new ol.style.Stroke({
            color: '#3399CC',
            width: 1.25,
          }),
        }),
      }),
    ],

    source: new ol.source.Vector(),

    type: 'modify',

    vertices: [],

    // Spread params argument.
    ...params,
  };

  mapview.interaction = interaction;

  mapview.Map.getTargetElement().style.cursor = 'crosshair';

  mapview.interaction.source.addFeature(mapview.interaction.Feature);

  // Set mapview.interaction.Layer source.
  mapview.interaction.Layer.setSource(mapview.interaction.source);

  // Set mapview.interaction.Layer style
  mapview.interaction.Layer.setStyle(mapview.interaction.Style);

  // Add mapview.interaction.Layer to mapview.
  mapview.Map.addLayer(mapview.interaction.Layer);

  /**
  @function escape
  @description 
  Ends the modification interaction when the Escape key is pressed.
  @param {Object} e The event object.
  */
  function escape(e) {
    e.key === 'Escape' && interaction.finish();
  }

  // Store the handler on the interaction so finish() can remove the exact listener that was added.
  interaction.escape = escape;

  //End the modification on escape key.
  document.addEventListener('keyup', interaction.escape);

  mapview.interaction.interaction = new ol.interaction.Modify(
    mapview.interaction,
  );

  // Will clear remove vertex popup.
  mapview.interaction.interaction.on('modifystart', (e) => {
    mapview.popup(null);
  });

  // The interaction has changes once the feature has been modified, eg. to confirm the cancel of a location interaction.
  mapview.interaction.interaction.on('modifyend', () => {
    interaction.changed = true;
  });

  if (typeof mapview.interaction.modifyend === 'function') {
    mapview.interaction.interaction.on(
      'modifyend',
      mapview.interaction.modifyend,
    );
  }

  // Add OL interaction to mapview.Map
  mapview.Map.addInteraction(mapview.interaction.interaction);

  // Assign snap interaction.
  mapview.interactions.snap(mapview);
}

/**
@function finish
@description
Ends the modification interaction, cleans up event listeners, and removes the interaction from the map.

The method acts on the interaction it was created for and only runs once. The mapview.interaction is deleted after the callback if it is still the finished interaction. A callback may have started a new interaction.
@param {Object} feature The modified feature to be passed to the callback function.
@param {Object} interaction The modify interaction to finish.
@param {mapview} mapview The mapview of the interaction.
*/
function finish(feature, interaction, mapview) {
  if (interaction.finished) return;

  interaction.finished = true;

  //Remove the escape key event listener
  document.removeEventListener('keyup', interaction.escape);

  // Remove snap interaction.
  interaction.snap?.remove?.();

  // Reset the cursor style.
  mapview.Map.getTargetElement().style.cursor = 'default';

  // Remove popup from mapview.
  mapview.popup(null);

  // Remove interaction from mapview.Map.
  mapview.Map.removeInteraction(interaction.interaction);

  // Clear the modify source.
  interaction.source.clear();

  // Remove draw Layer from mapview.Map.
  mapview.Map.removeLayer(interaction.Layer);

  interaction.callback?.(feature);

  if (mapview.interaction === interaction) delete mapview.interaction;
}

/**
@function getFeature
@description Returns the modified feature as a GeoJSON object.
@param {Object} interaction The modify interaction which holds the feature.
@param {mapview} mapview The mapview of the interaction.
@returns {Object} The modified feature in GeoJSON format.
*/
function getFeature(interaction, mapview) {
  return JSON.parse(
    interaction.format.writeFeature(interaction.Feature, {
      dataProjection: `EPSG:${interaction.srid || mapview.srid}`,
      featureProjection: 'EPSG:' + mapview.srid,
    }),
  );
}

/**
@function deleteCondition
@description Handles single-click events by displaying the vertex deletion action for eligible geometries.
@param {object} e The interaction event object.
@param {Object} interaction The modify interaction of the clicked feature.
@param {mapview} mapview The mapview of the interaction.
*/
function deleteCondition(e, interaction, mapview) {
  if (e.type !== 'singleclick') return;

  const params = {};

  params.geom = interaction.Feature.getGeometry();

  params.geomType = params.geom.getType();

  if (params.geomType === 'Point') return;

  params.coords = params.geom.getCoordinates();

  // Initialize empty list for popup content
  params.content = [];

  // Only allow to remove vertex on linestring with more than 2.
  if (params.geomType === 'LineString' && params.coords.length > 2) {
    params.content.push(mapp.utils.html`<li
      onclick=${() => removeVertex(e, interaction, mapview)}>
      ${mapp.dictionary.delete_vertex}`);
  }

  // Only allow to delete vertex on a polygon ring with more than 3 vertices. The ring may be a hole.
  if (
    params.geomType === 'Polygon' &&
    closestRingLength(params.geom, e.coordinate) > 4
  ) {
    params.content.push(mapp.utils.html`<li
      onclick=${() => removeVertex(e, interaction, mapview)}>
      ${mapp.dictionary.delete_vertex}`);
  }

  multipolygon(e, interaction, mapview, params);

  // Set popup
  mapview.popup({
    content: mapp.utils.html.node`<ul>${params.content}`,
    coords: params.geom.getClosestPoint(e.coordinate),
  });
}

/**
@function closestRingLength
@description
Returns the number of coordinates of the polygon ring closest to a coordinate. The ring may be the exterior ring or a hole. The Openlayers Modify interaction doesn't remove a vertex from a ring with 4 coordinates, because a ring is closed with its first coordinate.

@param {ol.geom.Polygon} polygon The polygon geometry.
@param {Array<number>} coordinate The clicked coordinate.
@returns {number} The number of coordinates of the closest ring.
*/
function closestRingLength(polygon, coordinate) {
  let ringLength;
  let minDist = Infinity;

  for (const ring of polygon.getCoordinates()) {
    const [x, y] = new ol.geom.LineString(ring).getClosestPoint(coordinate);

    const dist = (x - coordinate[0]) ** 2 + (y - coordinate[1]) ** 2;

    if (dist < minDist) {
      minDist = dist;
      ringLength = ring.length;
    }
  }

  return ringLength;
}

/**
@function removeVertex
@description Removes the clicked vertex from the feature of the modify interaction and shows the save and cancel context menu.

@param {Object} e The event object.
@param {Object} interaction The modify interaction of the clicked feature.
@param {mapview} mapview The mapview of the interaction.
*/
function removeVertex(e, interaction, mapview) {
  interaction.interaction.removePoint();
  interaction.vertices.push(
    interaction.Feature.getGeometry().getClosestPoint(e.coordinate),
  );
  mapview.popup(null);

  // Display save/cancel popup.
  interaction.interaction.dispatchEvent({
    type: 'modifyend',
    features: new ol.Collection([interaction.Feature]),
  });
}

/**
@function multipolygon
@description Adds the vertex deletion action when the selected polygon ring has enough vertices.

@param {Object} e The event object.
@param {Object} interaction The modify interaction of the clicked feature.
@param {Object} mapview The mapview object.
@param {Object} params The parameters object containing geometry information.
*/
function multipolygon(e, interaction, mapview, params) {
  if (params.geomType !== 'MultiPolygon') return;

  params.clickedPolyIndex = -1;
  params.minDist = Infinity;
  params.polygons = params.geom.getPolygons();

  params.polygons.forEach((poly, idx) => {
    const closest = poly.getClosestPoint(e.coordinate);
    const dx = closest[0] - e.coordinate[0];
    const dy = closest[1] - e.coordinate[1];
    const dist = dx * dx + dy * dy;

    if (dist < params.minDist) {
      params.minDist = dist;
      params.clickedPolyIndex = idx;
      params.ringLength = closestRingLength(poly, e.coordinate);
    }
  });

  if (params.ringLength > 4) {
    params.content.push(mapp.utils.html`<li
    onclick=${() => removeVertex(e, interaction, mapview)}>
    ${mapp.dictionary.delete_vertex}`);
  }

  // Add the option to delete the polygon part to the popup content
  params.content.push(mapp.utils.html`<li
    onclick=${onclick}>
    ${mapp.dictionary.delete_polygon_part}`);

  function onclick() {
    mapview.popup(null);

    const polygons = params.geom.getPolygons();
    const remaining = polygons.filter(
      (_, idx) => idx !== params.clickedPolyIndex,
    );

    if (remaining.length === 0) {
      // The last part is deleted. The finish method calls the callback with null.
      interaction.finish(null);
    } else {
      // Apply the filtered coordinates back to the geometry
      params.geom.setCoordinates(remaining.map((p) => p.getCoordinates()));

      // Refresh the visual display
      interaction.source.clear();
      interaction.source.addFeature(interaction.Feature);

      interaction.interaction.dispatchEvent({
        type: 'modifyend',
        features: new ol.Collection([interaction.Feature]),
      });
    }
  }
}
