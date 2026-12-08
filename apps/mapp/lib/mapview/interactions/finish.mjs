/**
## /mapview/interactions/finish

The module exports the finishCurrent method which the interaction methods call before they assign a new mapview.interaction.

The method is bound to a mapview as mapview.interactions.finish(retry) in the [decorator]{@link module:/mapview~decorate} method. Plugins which assign their own mapview.interaction call it instead of mapview.interaction.finish().

Dictionary entries:
- location_edit_discard

@requires /dictionary
@module /mapview/interactions/finish
*/

// The number of interactions finished before a callback cycle is assumed.
const MAX_FINISH = 10;

/**
@function finishCurrent

@description
Finishes the current mapview.interaction before a new interaction is assigned.

Starting a new interaction cancels the current interaction. The user must confirm before an interaction is cancelled which was started from a location entry [interaction.location] and has changes [interaction.changed], eg. a modified geometry. The method returns false while the confirm dialog is shown. A confirmed dialog finishes the location interaction and calls the retry function, eg. to start the interaction for which the location interaction was cancelled. The location interaction is kept if the dialog is cancelled.

The callback of a finished interaction may start another interaction synchronously, eg. the highlight interaction. The new interaction would be overwritten without a finish and its listeners would remain on the map. The finishCurrent method therefore finishes interactions until no interaction is current.

An interaction whose finish method doesn't delete the mapview.interaction is deleted after its finish.

Interaction callbacks which keep starting new interactions are a cycle. The method warns and returns false after a number of finished interactions. The last started interaction is still current and must not be overwritten by the caller, because its listeners and layers would remain on the map.

@param {mapview} [mapview] The mapview of the current interaction. Defaults to the bound mapview [this].
@param {Function} [retry] Called once the user has confirmed to cancel a location interaction with changes.
@returns {boolean} True if no interaction is current. False if the user must confirm to cancel a location interaction, or if an interaction is still current after the limit of finished interactions.
*/
export default function finishCurrent(mapview = this, retry) {
  if (requiresConfirm(mapview.interaction)) {
    void confirmFinish(mapview, mapview.interaction, retry);
    return false;
  }

  for (let count = 0; count < MAX_FINISH; count++) {
    const interaction = mapview.interaction;

    // No interaction is current.
    if (!interaction) return true;

    finishInteraction(mapview, interaction);
  }

  // The callback of the last finished interaction didn't start an interaction.
  if (!mapview.interaction) return true;

  // The callbacks of the finished interactions keep starting interactions.
  console.warn(
    `Interaction callbacks started more than ${MAX_FINISH} interactions while finishing the current interaction. The current interaction is not replaced.`,
  );

  return false;
}

/**
@function requiresConfirm

@description
An interaction started from a location entry which has changes must not be cancelled without a confirm.

@param {Object} [interaction] The current mapview.interaction.
@returns {boolean} True if the interaction must not be cancelled without a confirm.
*/
function requiresConfirm(interaction) {
  return !!(
    interaction?.location &&
    interaction.changed &&
    !interaction.finished
  );
}

/**
@function finishInteraction

@description
Finishes the interaction and deletes the mapview.interaction if the finish method didn't delete it.

@param {mapview} mapview The mapview of the interaction.
@param {Object} interaction The interaction to finish.
*/
function finishInteraction(mapview, interaction) {
  interaction.finish?.();

  // The finish method didn't delete its interaction.
  if (mapview.interaction === interaction) delete mapview.interaction;
}

/**
@function confirmFinish
@async

@description
Asks the user to confirm that the changes of the location interaction will be discarded.

Only one dialog is shown for an interaction. The finishCurrent method returns false without a dialog and the retry is not called if the dialog is already shown.

The interaction is not finished if it is no longer current when the dialog is confirmed, eg. because the escape key finished it. The retry is called in this case. The highlight interaction is restored if no interaction is current after a confirm without a retry function.

@param {mapview} mapview The mapview of the interaction.
@param {Object} interaction The location interaction with changes.
@param {Function} [retry] Called once the dialog has been confirmed.
*/
async function confirmFinish(mapview, interaction, retry) {
  if (interaction.confirmFinish) return;

  interaction.confirmFinish = true;

  const confirmed = await mapp.utils.confirm({
    text: mapp.dictionary.location_edit_discard,
  });

  delete interaction.confirmFinish;

  if (!confirmed) return;

  if (mapview.interaction === interaction) {
    finishInteraction(mapview, interaction);
  }

  if (typeof retry === 'function') {
    retry();
    return;
  }

  !mapview.interaction && mapview.interactions.highlight();
}
