/**
## ui/layers/panels/dataviews

The dataviews panel module exports the dataviews method.

@requires /ui/Dataview

@module /ui/layers/panels/dataviews
*/

/**
@function dataviews

@description
### mapp.ui.layers.panels.dataviews(layer)

The dataviews method returns a drawer with checkbox elements for each dataview object in `layer.dataviews{}`.

The dataviews will be decorated with the `mapp.ui.Dataview()` method.

Specifying `layer.dataviews.drawer: false` will prevent a drawer from being made for the dataview panel.

@param {layer} layer The decorated mapp layer object.

@property {object} layer.dataviews The layer dataviews.
@property {boolean} [dataviews.popout] Whether the drawer can be popped out into a dialog.
@property {string} [dataviews.classList] The string will be appended to the drawer element classlist.

@return {HTMLElement}
*/
export default function dataviews(layer) {
  const content = [];

  for (const [key, dataview] of Object.entries(layer.dataviews)) {
    // The dataview entry may be a flag.
    if (typeof dataview === 'string' || dataview === true || dataview === false)
      continue;

    Object.assign(dataview, {
      host: layer.mapview.host,
      key,
      layer,
    });

    // Reinstate target from the snapshot if it was lost (eg. saved as an HTMLElement and stripped by jsonParser).
    dataview.target ??= dataview._target;

    // Snapshot the original target before it is overwritten with a render element below.
    dataview._target ??= dataview.target;

    // Find tabview element from data-id attribute.
    populateTabview(dataview);

    // Skip tabview dataviews on mobile as they are not supported.
    if (dataview.tabview && mapp.utils.mobile()) continue;

    // Assign label for dataview.chkbox
    dataview.label ??= dataview.title || dataview.key;

    mapp.ui.utils.dataviewDialog(dataview);

    // Assign target html element for dataview.
    dataview.target =
      dataview.target instanceof HTMLElement
        ? dataview.target
        : mapp.utils.html.node`
        <div class="dataview-target">`;

    if (mapp.ui.Dataview(dataview) instanceof Error) continue;

    // Display dataview if layer and dv have display flag.
    layer.display && dataview.display && dataview.show();

    layer.showCallbacks.push(() => {
      if (dataview.display) {
        dataview.chkbox.querySelector('input').checked = true;
        dataview.show();
      }
    });

    layer.hideCallbacks.push(() => {
      // Only attempt to hide a dataview which is currently displayed.
      if (dataview.display) {
        dataview.chkbox.querySelector('input').checked = false;
        dataview.hide();

        // hide() clears the display flag; retain it so the dataview is shown again with the layer.
        dataview.display = true;
      }
    });

    content.push(dataview.chkbox);

    !dataview.tabview &&
      !dataview.dataview_dialog &&
      content.push(dataview.target);
  }

  // The dataviews are created but no panel is returned.
  if (layer.dataviews.hide) return;

  if (layer.dataviews.dialog) {
    layer.dataviews.dialog = {
      btn_label: 'Dataviews',
      title: 'Dataviews',
      icon: 'table_view',
      ...layer.dataviews.dialog,
    };
  }

  // Create a drawer with the dataview chkbox controls.
  const drawer = mapp.ui.elements.drawer({
    drawer: layer.dataviews.drawer,
    class: layer.dataviews.classList || '',
    content,
    data_id: `${layer.key}-dataviews-drawer`,
    layer,
    header: mapp.utils.html`
      <h3>${mapp.dictionary.layer_dataview_header}</h3>`,
    popout: layer.dataviews.popout,
    dialog: layer.dataviews.dialog,
  });

  return drawer;
}

/**
@function populateTabview

@description
Adds show and hide methods for dataviews with a tabview target

@param {layer} dataview The dataview to add the show nad hide functions to.
*/
function populateTabview(dataview) {
  // Only query a tabview for a string target, with the value quoted in
  // the selector. An HTMLElement target (or no target) is not a valid
  // selector and would throw.
  dataview.tabview =
    typeof dataview.target === 'string'
      ? document.querySelector(`[data-id="${dataview.target}"]`)
      : null;

  // Return if the named tabview is not found in document.
  if (dataview.tabview) {
    dataview.show ??= () => {
      // Create tab after dataview creation is complete.
      dataview.tabview.dispatchEvent(
        new CustomEvent('addTab', { detail: dataview }),
      );

      // Show the dataview tab.
      dataview.show();
    };

    dataview.hide ??= () => {
      dataview.display = false;
      dataview.remove();
    };
  }
}
