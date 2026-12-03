/**
## /mapview/interactions/finish

The module exports the finishCurrent method which the interaction methods call before they assign a new mapview.interaction.

The method is bound to a mapview as mapview.interactions.finish() in the [decorator]{@link module:/mapview~decorate} method. Plugins which assign their own mapview.interaction call it instead of mapview.interaction.finish().

@module /mapview/interactions/finish
*/

// The number of interactions finished before a callback cycle is assumed.
const MAX_FINISH = 10;

/**
@function finishCurrent

@description
Finishes the current mapview.interaction before a new interaction is assigned.

The callback of a finished interaction may start another interaction synchronously, eg. the highlight interaction. The new interaction would be overwritten without a finish and its listeners would remain on the map. The finishCurrent method therefore finishes interactions until no interaction is current.

An interaction whose finish method doesn't delete the mapview.interaction is deleted after its finish.

Interaction callbacks which keep starting new interactions are a cycle. The method warns and returns after a number of finished interactions.

@param {mapview} [mapview] The mapview of the current interaction. Defaults to the bound mapview [this].
*/
export default function finishCurrent(mapview = this) {
  for (let count = 0; count < MAX_FINISH; count++) {
    const interaction = mapview.interaction;

    // No interaction is current.
    if (!interaction) return;

    interaction.finish?.();

    // The finish method didn't delete its interaction.
    if (mapview.interaction === interaction) delete mapview.interaction;
  }

  // The callbacks of the finished interactions keep starting interactions.
  if (mapview.interaction) {
    console.warn(
      `Interaction callbacks started more than ${MAX_FINISH} interactions while finishing the current interaction.`,
    );
  }
}
