/**
## /mapview/interactions/draw

The module exports the draw interaction method which is bound to a mapview in the [decorator]{@link module:/mapview~decorate} method.

@requires /mapview/contextMenu
@requires /mapview/interactions/finish
@module /mapview/interactions/draw
*/

import contextMenu from '../contextMenu.mjs';
import finishCurrent from './finish.mjs';

/**
@function draw

@description
Defines the behaviour for a draw interaction performed on the map.

@param {object} params The params object is spread into the interaction defaults.
@param {mapview} mapview The mapview object to which the interaction will be added.
*/
export default function draw(params, mapview = this) {
  // Finish the current interaction and any interaction started by its callback.
  // The current interaction must not be overwritten if it could not be finished.
  if (!finishCurrent(mapview, () => draw(params, mapview))) return;

  // Assign params onto the defaults as mapview.interaction.
  mapview.interaction = {
    condition: (e) => {
      if (mapview.interaction.wait) return false;

      // Right click
      if (e.originalEvent.buttons === 2) {
        // Remove last vertex.
        mapview.interaction.interaction.removeLastPoint();
        mapview.interaction.vertices.pop();

        const moveEvent = new ol.MapBrowserEvent(
          'pointermove',
          mapview.Map,
          e.originalEvent,
        );
        mapview.interaction.interaction.handleEvent(moveEvent);

        mapview.interaction.conditions?.forEach(
          (fn) => typeof fn === 'function' && fn(e),
        );
        return false;
      }

      // Left click.
      if (e.originalEvent.buttons === 1) {
        mapview.interaction.vertices.push(e.coordinate);
        mapview.popup(null);

        mapview.interaction.conditions?.forEach(
          (fn) => typeof fn === 'function' && fn(e),
        );
        return true;
      }
    },

    // Bound to the mapview param, since a retry from finishCurrent calls draw without a receiver.
    drawend: contextMenu.draw.bind(mapview),

    finish,

    format: new ol.format.GeoJSON(),

    getFeature,

    // The Layer is required for generated features such as isolines.
    Layer: new ol.layer.Vector({
      zIndex: params.layer?.zIndex || 99,
    }),

    // Bind context menu from mapp ui elements.
    source: new ol.source.Vector(),

    style: [
      new ol.style.Style({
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

    // Whether the draw interaction event should be handled.
    type: 'draw',

    // OL Style for sketch feature.
    vertices: [],

    // Spread params argument.
    ...params,
  };

  // The escape and finish methods act on their own interaction, which may no longer be the current mapview.interaction.
  const interaction = mapview.interaction;

  // Change cursor style over mapview element.
  mapview.Map.getTargetElement().style.cursor = 'crosshair';

  // Set mapview.interaction.Layer source.
  mapview.interaction.Layer.setSource(mapview.interaction.source);

  // Add mapview.interaction.Layer to mapview.
  mapview.Map.addLayer(mapview.interaction.Layer);

  document.addEventListener('keyup', escape);

  function escape(e) {
    e.key === 'Escape' && interaction.finish();
  }

  // Create OL draw interaction.
  mapview.interaction.interaction = new ol.interaction.Draw(
    mapview.interaction,
  );

  // Set drawstart event method.
  mapview.interaction.interaction.on('drawstart', (e) => {
    // The interaction has changes once a vertex has been drawn, eg. to confirm the cancel of a location interaction.
    interaction.changed = true;

    // Get the draw feature geometry.
    const geometry = e.feature.getGeometry();

    async function onChange() {
      mapview.popup({
        content: mapp.utils.html.node`
          <div style="padding: 5px">
          ${await mapp.utils.convert(
            // Get the geometry metric figure.
            mapview.metrics[mapview.interaction.tooltip.metric](geometry),

            // Options argument for conversion.
            mapview.interaction.tooltip,
          )}`,
      });
    }

    // Assign an onchange method to the geometry for the tooltip.
    mapview.interaction.tooltip &&
      geometry.on('change', mapview.interaction.tooltip.onChange || onChange);

    // Clear the source
    mapview.interaction.source.clear();

    // Remove the popup.
    mapview.popup(null);
  });

  if (typeof mapview.interaction.drawend === 'function') {
    mapview.interaction.interaction.on('drawend', mapview.interaction.drawend);
  }

  // Add OL interaction to mapview.Map
  mapview.Map.addInteraction(mapview.interaction.interaction);

  // Assign snap interaction.
  mapview.interactions.snap(mapview);

  // Get first feature from the source of its own interaction as GeoJSON.
  // The interaction may no longer be the current mapview.interaction.
  function getFeature() {
    // Return feature as geojson.
    return JSON.parse(
      interaction.format.writeFeature(
        // Get first OL feature from source.
        interaction.source.getFeatures()[0],
        {
          // The layer srid has precedence over the srid param and the mapview srid.
          dataProjection: `EPSG:${
            interaction.layer?.srid || interaction.srid || mapview.srid
          }`,
          featureProjection: 'EPSG:' + mapview.srid,
        },
      ),
    );
  }

  function finish(feature) {
    // The interaction is only finished once.
    if (interaction.finished) return;

    interaction.finished = true;

    document.removeEventListener('keyup', escape);

    // Remove snap interaction.
    interaction.snap?.remove?.();

    // Reset the cursor style.
    mapview.Map.getTargetElement().style.cursor = 'default';

    // Remove popup from mapview.
    mapview.popup(null);

    // Remove interaction from mapview.Map.
    mapview.Map.removeInteraction(interaction.interaction);

    // Remove draw Layer from mapview.Map.
    mapview.Map.removeLayer(interaction.Layer);

    interaction.callback?.(feature);

    // A callback may have started a new interaction.
    if (mapview.interaction === interaction) delete mapview.interaction;
  }
}
