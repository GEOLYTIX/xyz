/**
## /mapview/contextMenu

The module exports the draw and modify context menu methods for the mapview interactions. The context menu is shown in the mapview popup.

@requires /dictionary
@requires /mapview/popup

@module /mapview/contextMenu
*/

export default {
  draw,
  modify,
};

/**
@function modify
@description
This is a context menu for the modify interaction.
It pushes the save and cancel options to the context menu.

The context menu acts on the interaction of the modifyend event, which may no longer be the current mapview.interaction when an option is clicked.
@param {Object} e The event object.
@param {Object} [interaction=this.interaction] The modify interaction of the modifyend event.
@returns {void}
*/
function modify(e, interaction = this.interaction) {
  e?.preventDefault?.();

  const menu = [];

  menu.push(
    // Show save option in contextmenu
    mapp.utils.html`
    <li
      onclick=${() => interaction.finish(interaction.getFeature())}>
      ${mapp.dictionary.save}`,

    // Add cancel option to contextmenu.
    mapp.utils.html`
    <li
      onclick=${() => interaction.finish()}>
      ${mapp.dictionary.cancel}`,
  );

  // Set context menu popup on last vertex.
  this.popup({
    content: mapp.utils.html.node`<ul>${menu}`,
    coords: interaction.vertices[interaction.vertices.length - 1],
  });
}

/**
@function draw
@description
This is a context menu for the draw interaction.
It pushes the save and cancel options to the context menu.

The context menu acts on the interaction of the drawend event. The popup is shown after a timeout and is not shown if the interaction has been finished before, eg. by the escape key.
@param {Object} e The event object.
@returns {void}
*/
function draw(e) {
  const interaction = this.interaction;

  if (interaction.vertices.length === 0) return;

  const menu = [];

  menu.push(
    mapp.utils.html`
  <li
    onclick=${() => interaction.finish(interaction.getFeature())}>
      ${mapp.dictionary.save}`,
    mapp.utils.html`
    <li
      onclick=${() => interaction.finish()}>
      ${mapp.dictionary.cancel}`,
  );

  // Set timeout to for the drawend popup to appear after async onchange event popup.
  setTimeout(() => {
    // The interaction was finished before the timeout.
    if (interaction.finished) return;

    this.popup({
      autoPan: true,
      content: mapp.utils.html.node`<ul>${menu}`,
      coords: interaction.vertices[interaction.vertices.length - 1],
    });
  }, 100);
}
