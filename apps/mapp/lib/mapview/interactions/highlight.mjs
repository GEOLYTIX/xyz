/**
## /mapview/interactions/highlight

The module exports the highlight interaction method which is bound to a mapview in the [decorator]{@link module:/mapview~decorate} method.

@requires /location/get
@requires /location/nnearest
@requires /mapview/allFeatures

@requires /mapview/interactions/finish
@module /mapview/interactions/highlight
*/

import finishCurrent from './finish.mjs';

/**
@typedef {Object} interaction The highlight interaction object.
@property {Function} getFeature Method to return a feature from the highlight or click event methods.
@property {Function} longClickMethod Defaults to [mapview.allFeatures()]{@link module:/mapview/allFeatures}
@property {Number} longClickTimeout Timeout for the execution of the longClickMethod.
@property {Integer} longClickMS Milliseconds for longClickTimeout. Defaults to 500ms.
@property {Boolean} longClick Execute longClick method.
@property {Number} hitTolerance Pixel distance for detection of features on pixel. Defaults to 5pixel.
@property {Set} candidateKeys A set of candidate features under the cursor.
@property {Object} current The current highlighted feature.
@property {Function} Click The click method for the interaction. This will shortcircuit the getFeature method.
@property {Function} noLocationClick The noLocationClick method for the interaction, this is only ran if there is no current highlight interaction, and Click method is not available. This will shortcircuit the getFeature method.
@property {Boolean} clicked The click method was recently called.
*/

/**
@function highlight

@description
The highlight interaction method is bound to a mapview object [this].

The highlight interaction method will call the finish() method of the mapview.interaction before assigning a highlight interaction object as mapview.interaction.

The event methods and the finish method act on the highlight interaction object they were created for, which may no longer be the current mapview.interaction.

The configuration params are spread into the interaction configuration overriding any of the defaults.

The highlight interaction works by assigning mousedown, touchstart, mouseup, and mouseleave events to the mapview.Map object.

The optional getLocation function property will be executed the [mapp.location.get()]{@link module:/location/get~get} method.

@param {object} params The params object is spread into the interaction defaults.
@param {mapview} mapview The mapview object to which the interaction will be added.
*/
export default function highlight(params, mapview = this) {
  // Finish the current interaction and any interaction started by its callback.
  // The current interaction must not be overwritten if it could not be finished.
  if (!finishCurrent(mapview, () => highlight(params, mapview))) return;

  const interaction = {
    candidateKeys: new Set(),

    candidates: {},

    finish,

    getFeature,

    hitTolerance: 5,

    layerFilter,

    longClickMethod: mapview.allFeatures,

    longClickMS: 500,

    // Filter for layers which have a highlight style.
    type: 'highlight',

    // Spread params argument.
    ...params,
  };

  mapview.interaction = interaction;

  // pointerMove will highlight features.
  mapview.Map.on('pointermove', pointerMove);

  // click will select the highlighted feature.
  mapview.Map.on('click', click);

  mapview.Map.getTargetElement().addEventListener('mousedown', mouseDown);

  mapview.Map.getTargetElement().addEventListener('touchstart', touchStart);

  mapview.Map.getTargetElement().addEventListener('mouseup', mouseUp);

  mapview.Map.getTargetElement().addEventListener('mouseleave', mouseleave);

  /**
  @function layerFilter

  @description
  The layerFilter method filters mapview layers with a qID. A layer with `selectable: false` is filtered out, so its features are neither highlighted nor selected, whether or not they are clustered.

  @param {Object} L Openlayers layer.
  */
  function layerFilter(L) {
    return Object.values(mapview.layers).some(
      (layer) => layer.qID && layer.selectable !== false && layer.L === L,
    );
  }

  /**
  @function mouseleave

  @description
  The mouseleave event method will be triggered when the cursor leaves the mapview.Map element.

  The method will empty the interaction.candidateKeys set and call the clear method.
  */
  function mouseleave() {
    // Reset candidateKeys Set
    interaction.candidateKeys = new Set();
    clear();
  }

  /**
  @function mouseDown

  @description
  The mouseDown event method enables the longClickMethod.

  The cursor is set to wait after the longClickTimeout event.

  The longClickTimeout is cleared in the pointerMove and click event methods.
  */
  function mouseDown() {
    // Short circuit the mouseDown event method if the longClickMethod is falsy.
    if (!interaction.longClickMethod) return;

    delete interaction.longClick;

    interaction.longClickTimeout && clearTimeout(interaction.longClickTimeout);

    interaction.longClickTimeout = setTimeout(() => {
      interaction.longClick = true;
      mapview.Map.getTargetElement().style.cursor = 'wait';
    }, interaction.longClickMS);
  }

  /**
  @function mouseUp

  @description
  The mouseUp event method reset the cursor to auto.
  */
  function mouseUp() {
    mapview.Map.getTargetElement().style.cursor = 'auto';
  }

  /**
  @function pointerMove

  @description
  The pointerMove event method will remove longClick state when the map is panned.

  The interaction.candidates{} object is reset to empty.

  The featureCallback method which assigns features to the interaction.candidates{} object is passed as callback argument to the forEachFeatureAtPixel method with the interaction.layerFilter and interaction.hitTolerance in the options argument.

  The highlight will be cleared and the method will shortcircuit if no candidate feature has been found at the pixel.

  A feature which is not in the interaction.candidateKeys will be identified. The candidates are assumed to be the same as the candidateKeys set if all candidates are in the set and the length is the same. The method will shortcircuit in this case. Otherwise the candidateKeys set will be assigned from the candidates object keys.

  The first key from candidates object keys will be assigned as the candidateKey if yet undefined and the set is not the same.

  The feature is now assigned from the candidates object identified by the candidateKey.

  The pointerMove method will be called from a touch click event in order to select features on a touch screen. However there is no cursor and the highlight style should not be applied nor should the hover method be called. The pointerMove method will shortcircuit if called with a touch event.

  Otherwise the cursor will check to a pointer if selection is possible.

  The feature will be passed as argument to a feature.layer.hover method.

  Finally the layer.L change event will be called to trigger the featureStyle render.

  @param {Object} e The pointerMove event.
  @property {Object} e.pixel The pixel object for the current pointer location.
  */
  function pointerMove(e) {
    // Undo longClick state
    if (interaction.longClick) {
      delete interaction.longClick;
      mapview.Map.getTargetElement().style.cursor = 'grab';
    }

    interaction.candidates = {};

    mapview.Map.forEachFeatureAtPixel(e.pixel, featureCallback, {
      hitTolerance: interaction.hitTolerance,
      layerFilter: interaction.layerFilter,
    });

    const objectKeys = Object.keys(interaction.candidates);

    if (!objectKeys.length) {
      // There is no candidate to highlight.
      interaction.candidateKeys.clear();
      clear();
      return;
    }

    // Find the key of a candidate not in the candidateKeys set.
    let candidateKey = objectKeys.find((key) => {
      return !interaction.candidateKeys.has(key);
    });

    // candidateKeys set is assumed to be equal to candidates keys.
    if (!candidateKey && objectKeys.length === interaction.candidateKeys.size)
      return;

    // Assign new Set of candidateKeys.
    interaction.candidateKeys = new Set(objectKeys);

    candidateKey ??= objectKeys[0];

    const feature = interaction.candidates[candidateKey];

    // Assign feature.layer from mapview.layer
    feature.layer = mapview.layers[feature.L.get('key')];

    // Assign feature.id from id property or getId method.
    feature.id = feature.F.get('id') || feature.F.getId();

    // Required for featureStyle() styling of highlight feature.
    feature.layer.highlight = feature.id;

    // Clear highlight if current feature is on a different layer.
    if (interaction.current?.layer.key !== feature.layer.key) {
      clear();
    }

    // Assign feature as current.
    interaction.current = feature;

    if (e.originalEvent.pointerType !== 'mouse') {
      // The pointMove() method maybe called from touch/click event.
      e.type !== 'pointermove' && interaction.getFeature(feature);

      // Touch events should not highlight style features or call hover method since there is no cursor.
      clear();
      return;
    }

    if (feature.layer.infoj) {
      // Change cursor if the highlight is selectable.
      mapview.Map.getTargetElement().style.cursor = 'pointer';
    }

    // Execute hover method assigned to the current feature layer.
    feature.layer.style?.hover?.method?.(feature.F, feature.layer);

    interaction.current.layer.L.changed();
  }

  /**
  @function featureCallback
  @description
  The featureCallback method is provided as function argument with the layer filter and pixel hit tolerance options to Openlayers forEachFeatureAtPixel method. The featureCallback method will assign features as candidates for the highlight interaction to the interaction.candidates{} object.

  @param {Object} F The OL Feature object.
  @param {Object} L The OL Layer object.
  */
  function featureCallback(F, L) {
    // get layerKey from key property or ol object L Uid.
    const layerKey = L.get('key') || ol.util.getUid(L);

    // get featureID from id property, getId method or ol object F Uid.
    const featureID = F.get('id') || F.getId() || ol.util.getUid(F);

    // Compose candidate key from layerKey and featureID.
    const key = `${layerKey}!${featureID}`;

    interaction.candidates[key] = { key, F, L };
  }

  /**
  @function click

  @description
  The click() method is assigned to the mapview.Map element click event listener.
  The method will reset the cursor and check for execution of the interaction.longClickMethod.

  The method is debounced to 600ms with interaction.clicked flag.

  The pointerMove method will be called with the click event [location] to get a feature without a cursor.

  The interaction.Click method will be called if it exists. This will shortcircuit the getFeature method.

  The interaction.noLocationClick method will be called if no current location is available.

  Otherwise the interaction.current feature is passed to the interaction.getFeature method.

  @param {Object} e The calling event.
  */
  function click(e) {
    // Reset cursor.
    mapview.Map.getTargetElement().style.cursor = 'auto';

    clearTimeout(interaction.longClickTimeout);

    if (interaction.longClick) {
      interaction.longClickMethod(e, mapview);
      return;
    }

    // Limit click event to 600ms
    if (interaction.clicked) return;

    interaction.clicked = setTimeout(() => {
      interaction.clicked = null;
    }, 600);

    // There is no current highlighted feature without pointerMove.
    // Simulate pointermove on the touch click coordinates.
    if (e.originalEvent.pointerType === 'touch') {
      interaction.candidateKeys = new Set();
      e.type = 'touchClick';
      pointerMove(e);
      return;
    }

    // Remove any existing popup. e.g. Cluster select dialogue.
    mapview.popup(null);

    // if there's an interaction.Click method, execute it.
    if (typeof interaction.Click === 'function') {
      // Execute the Click method
      interaction.Click(e);
      return;
    }

    // if there's an interaction.noLocationClick method
    if (
      !interaction.current &&
      typeof interaction.noLocationClick === 'function'
    ) {
      // Execute the noLocationClick method
      interaction.noLocationClick(e);
      return;
    }

    // Get the feature from the current highlight.
    if (interaction.current) {
      interaction.getFeature(interaction.current);
    }
  }

  /**
  @function clear

  @description
  The clear method will clear the current feature and shortcircuit if there is no current feature.

  The infotip object [eg. hover] will be removed.

  The cursor will be reset.

  The layer.L change event will be called to trigger the featureStyle render.
  */
  function clear() {
    // Highlight has already been cleared.
    if (!interaction.current) return;

    mapview.infotip(null);

    mapview.Map.getTargetElement().style.cursor = 'auto';

    // Prevent highlight render.
    delete interaction.current.layer.highlight;

    interaction.current.layer.L.changed();

    // Delete the current highlight feature after render.
    // The [feature] current.layer object is required for the featureStyle render.
    delete interaction.current;
  }

  /**
  @function getFeature

  @description
  The getFeature method deals with cluster features.

  A dialog to select a cluster feature will be presented.

  The interaction.getFeature method can be overwritten in the params passed to the highlight interaction.

  The nnearest method is called for cluster features which are not created from a vector source.

  The method returns without a popup or location request for a feature of a layer with `selectable: false`, and for a feature of a layer without an infoj, since [location.get()]{@link module:/location/get~get} returns without one. A layer without an infoj stays selectable if the interaction has a getLocation method, which location.get() calls first.

  @param {Object} feature The feature to get.
  */
  function getFeature(feature) {
    if (feature.layer?.selectable === false) return;

    // A layer without infoj has no location to show, unless the interaction gets its locations.
    if (!feature.layer?.infoj && typeof interaction.getLocation !== 'function')
      return;

    // Get the properties of the current highlight feature.
    const featureProperties = feature.F.getProperties();

    // The feature is a cluster feature.
    if (featureProperties.count > 1) {
      const features = feature.F.get('features');

      // Features are clustered in source.
      if (Array.isArray(features)) {
        // Get list of cluster feature label and id.
        const featuresList = features.map((F) => {
          const featureProperties = F.getProperties();
          return {
            id: featureProperties.id,
            label: featureProperties[feature.layer.cluster?.label],
          };
        });

        // Create list for cluster features.
        const list = featuresList.map(
          (li) => mapp.utils.html.node`<li
          onpointerup=${(e) => {
            mapview.popup(null);
            void mapp.location.get({
              id: li.id,
              layer: feature.layer,
              table: feature.layer.table || feature.layer.tableCurrent(),
            });
          }}>${li.label || li.id}`,
        );

        const content = mapp.utils.html.node`<ul class="list">${list}`;

        // Display the popup to select cluster feature.
        mapview.popup({
          autoPan: true,
          content,
          coords: feature.F.getGeometry().getCoordinates(),
        });

        return;
      }

      // Features are not clustered in source.
      void mapp.location.nnearest({
        feature: feature.F,
        layer: feature.layer,
        mapview,
        table: feature.layer.table || feature.layer.tableCurrent(),
      });
      return;
    }

    // Get feature location.
    void mapp.location.get({
      id: feature.id,
      layer: feature.layer,
      table: feature.layer.table || feature.layer.tableCurrent(),
    });
  }

  /**
  @function finish

  @description
  The [highlight] interaction will be cleared.
  
  Any popup will be removed from mapview.

  Event listener will be removed the mapview.Map element.

  The interaction is only finished once. The mapview.interaction is deleted after the callback if it is still the finished interaction. A callback may have started a new interaction.
  */
  function finish() {
    if (interaction.finished) return;

    interaction.finished = true;

    // A pending long click must not set the wait cursor after the finish.
    clearTimeout(interaction.longClickTimeout);

    // Clear must be called before interaction is nulled.
    clear();

    // Remove popup from mapview.
    mapview.popup(null);

    // Remove event listener from mapview.
    mapview.Map.un('pointermove', pointerMove);
    mapview.Map.un('click', click);
    mapview.Map.getTargetElement().removeEventListener('mousedown', mouseDown);
    mapview.Map.getTargetElement().removeEventListener(
      'touchstart',
      touchStart,
    );
    mapview.Map.getTargetElement().removeEventListener('mouseup', mouseUp);
    mapview.Map.getTargetElement().removeEventListener(
      'mouseleave',
      mouseleave,
    );

    interaction.callback?.();

    if (mapview.interaction === interaction) delete mapview.interaction;
  }
}

/**
@function touchStart

@description
The touchStart event prevents the mouseDown event on touch input.
*/
function touchStart(e) {
  e.preventDefault();
}
