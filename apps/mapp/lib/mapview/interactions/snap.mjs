/**
## /mapview/interactions/snap

@module /mapview/interactions/snap
*/

/**
@function snap
@description
Sets up the snap interaction for the mapview.

@param {mapview} mapview
@property {object} mapview.layers The map layers object.
@property {object} mapview.interaction The interaction object.
@property {object} interaction.snap The snap interaction configuration.
@property {string} [mapview.interaction.snap.layer] The key of the layer to snap to.
*/
export default function (mapview) {
  // The current draw/modify interaction doesn't snap.
  if (!mapview.interaction.snap) return;

  // The remove method acts on the snap of its own interaction, which may no longer be the current mapview.interaction.
  const interaction = mapview.interaction;

  if (mapview.interaction.snap === true) {
    // Assign the interaction layer as snap layer if snap is true.
    mapview.interaction.snap = {
      layer: mapview.interaction.layer.key,
    };
  }

  if (typeof mapview.interaction.snap === 'string') {
    // Assign the interaction layer as snap layer if snap is a string.
    mapview.interaction.snap = {
      layer: mapview.interaction.snap,
    };
  }
  // Assign mapview and interaction to be _this.
  mapview.interaction.snap = {
    /**
     * Removes the snap interaction and related resources.
     */
    remove: () => {
      // The tile layer and the tileloadend event are for the featureSource of the snap layer, which may not be the layer of the interaction.
      const featureSource = interaction.snap.layer?.featureSource;

      if (featureSource) {
        // Detach tile load event,
        featureSource.un('tileloadend', tileloadend);

        // Remove featureSource layer from mapview.Map,
        mapview.Map.removeLayer(interaction.snap.vectorTileLayer);

        // And clear featureSource.
        featureSource.clear();
      }

      mapview.Map.removeInteraction(interaction.snap.interaction);
    },

    ...mapview.interaction.snap,
  };

  // Check if snap layer exists in mapview.layers.
  if (!mapview.layers[mapview.interaction.snap.layer]) {
    console.warn(
      `Unable to snap to layer:${mapview.interaction.snap.layer} as it is not found in mapview.layers.`,
    );
    return;
  }

  // Assign snap layer from key if defined.
  mapview.interaction.snap.layer &&=
    mapview.layers[mapview.interaction.snap.layer] || mapview.interaction.layer;

  // Assign interaction as snap layer if undefined.
  mapview.interaction.snap.layer ??= mapview.interaction.layer;

  mapview.interaction.snap.layer.show();

  /**
   * Callback function for the `tileloadend event of the feature source.
   * Adds features from the loaded tile to the snap source.
   * @param {ol.TileLoadEvent} e - The tile load event.
   */
  function tileloadend(e) {
    const features = e.tile.getFeatures();

    // Try adding features to prevent a crash adding the same feature twice.
    try {
      interaction.snap.source.addFeatures(features);
    } catch {}
  }

  if (mapview.interaction.snap.layer.featureSource) {
    // Create new Vector source for snap features.
    mapview.interaction.snap.source = new ol.source.Vector();

    // Assign loadend event to MVT layer featureSource.
    mapview.interaction.snap.layer.featureSource.on('tileloadend', tileloadend);

    mapview.interaction.snap.vectorTileLayer = new ol.layer.VectorTile({
      opacity: 0,
      source: mapview.interaction.snap.layer.featureSource,
    });

    // Add invisible tile layer for the featureSource to trigger tile loads.
    mapview.Map.addLayer(mapview.interaction.snap.vectorTileLayer);
  } else {
    // Assign vector source as snap source for vector layer.
    mapview.interaction.snap.source =
      mapview.interaction.snap.layer.L.getSource();
  }

  // Create snap interaction with snap.source.
  mapview.interaction.snap.interaction = new ol.interaction.Snap({
    source: mapview.interaction.snap.source,
  });

  // Add snap.interaction to mapview.Map
  mapview.Map.addInteraction(mapview.interaction.snap.interaction);
}
