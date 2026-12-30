/**
## /mapview/interactions/zoom

The module exports the zoom interaction method which is bound to a mapview in the [decorator]{@link module:/mapview~decorate} method.

@requires /mapview/interactions/finish
@module /mapview/interactions/zoom
*/

import finishCurrent from './finish.mjs';

/**
@function zoom

@description
Defines the behaviour for a zoom interaction performed on the map.

@param {object} params The params object is spread into the interaction defaults.
@param {mapview} mapview The mapview object to which the interaction will be added.
*/
export default function zoom(params, mapview = this) {
  // Finish the current interaction and any interaction started by its callback.
  // The current interaction must not be overwritten if it could not be finished.
  if (!finishCurrent(mapview, () => zoom(params, mapview))) return;

  mapview.interaction = {
    finish: finish,

    Layer: new ol.layer.Vector({
      source: new ol.source.Vector(),
    }),

    // Spread params argument.
    ...params,
  };

  // The finish method acts on its own interaction, which may no longer be the current mapview.interaction.
  const interaction = mapview.interaction;

  mapview.interaction.Layer.getSource().clear();

  mapview.Map.addLayer(mapview.interaction.Layer);

  mapview.Map.getTargetElement().style.cursor = 'zoom-in';

  mapview.interaction.interaction = new ol.interaction.Draw({
    geometryFunction: ol.interaction.Draw.createBox(),
    source: mapview.interaction.Layer.getSource(),
    style: {
      'fill-color': '#fff9',
      'stroke-color': '#ddd',
    },
    type: 'Circle',
  });

  mapview.interaction.interaction.on('drawend', (e) => {
    mapview.fitView(e.feature.getGeometry().getExtent());

    // Openlayers dispatches a dblclick in the pointerup which ends the box if the two clicks are less than 250ms apart.
    // The Draw interaction blocks the dblclick from the DoubleClickZoom interaction as long as it is on the map.
    // The interaction is therefore finished in the next task, after the pointerup.
    setTimeout(finish);
  });

  mapview.Map.addInteraction(mapview.interaction.interaction);

  function finish() {
    // The interaction is only finished once.
    if (interaction.finished) return;

    interaction.finished = true;

    // The map target may have been detached before the deferred finish.
    const target = mapview.Map.getTargetElement();

    if (target) target.style.cursor = 'auto';

    mapview.Map.removeInteraction(interaction.interaction);

    mapview.Map.removeLayer(interaction.Layer);

    interaction.Layer.getSource().clear();

    interaction.callback?.();

    // A callback may have started a new interaction.
    if (mapview.interaction === interaction) delete mapview.interaction;
  }
}
