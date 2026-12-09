/**
### /location/decorate

The location decorator module provides methods to decorate an object as location typedef.

Dictionary entries:
- confirm_delete
- location_save_changes

@requires /dictionary
@requires /utils/xhr
@requires /utils/paramString
@requires /utils/dialogs

@module /location/decorate
*/

/**
@global
@typedef {Object} location
A decorated mapp location.

@property {layer} layer The layer from which the location data was queried.
@property {string} [getTemplate="location_get"] Query from which to retrieve location data.
@property {string} [table] Layer table from which to get the location data.
@property {Array} Layers Array of Openlayer Layers (with Source) to store geometries associated with the location.
@property {Array} updateCallbacks An array of methods called in the execution of the location.update() method.
@property {Array} removeCallbacks An array of methods called in the execution of the location.remove() method.
@property {Array} infoj Array of infoj-entry objects with their values populated by the location get() method.
@property {function} confirmUpdate {@link module:/location/decorate~confirmUpdate}
@property {function} getExtent {@link module:/location/decorate~getExtent}
@property {function} flyTo {@link module:/location/decorate~flyTo}
@property {function} lock {@link module:/location/decorate~lock}
@property {Object} locks The location view locks which have not been released, keyed by a unique lock key with the id of the lock holder as value.
@property {function} lockView {@link module:/location/decorate~lockView}
@property {function} removeEdits {@link module:/location/decorate~removeEdits}
@property {function} restoreEdits {@link module:/location/decorate~restoreEdits}
@property {function} removeLayer {@link module:/location/decorate~removeLayer}
@property {function} remove {@link module:/location/decorate~remove}
@property {function} syncFields {@link module:/location/decorate~syncFields}
@property {function} update {@link module:/location/decorate~update}
@property {string} [updateTemplate='location_update'] The query template for the location update post query.
@property {Promise} [updatePending] The pending location update which a subsequent update must wait for.
@property {HTMLElement} [view] The location view displayed in the location listview in the default Mapp application view.
*/

/**
@function decorate

@description
The location decorator method creates mapp-location typedef object from a JSON location.

@param {object} location JSON location.

@returns {location} Decorated Mapp Location.
*/
export default function decorate(location) {
  Object.assign(location, {
    confirmUpdate,
    getExtent,
    flyTo,
    Layers: [],
    lock,
    locks: {},
    lockView,
    removeLayer,
    remove,
    removeCallbacks: [],
    removeEdits,
    restoreEdits,
    syncFields,
    trash,
    update,
    updateCallbacks: [],
    updateTemplate: 'location_update',
  });

  return location;
}

/**
@function remove
@this location

@description
The remove method is bound to a location in the location.decorate method.

this being the location, the method will first remove itself to prevent the method being called twice.

The remove method will free the location record by deleting the location.hook.

A location.view HTMLElement will be removed from the DOM.

Any Openlayers layer in the location.Layers[] array will be removed from the mapview.

A modify or draw interaction which was started from an entry of the location [interaction.location] is finished. Any other interaction is kept, eg. a plugin interaction or the edit of another location. The highlight interaction will be assigned to the location mapview if no interaction is current.

The location layer will be reload [and restyled in the process].

Any methods in the location.removeCallbacks[] array will be executed.
*/
function remove() {
  // Checks may be performed after async oprations
  // whether a location has already been removed.
  delete this.remove;

  this.layer.mapview.hooks && mapp.hooks.filter('locations', this.hook);

  delete this.layer.mapview.locations[this.hook];

  this.view instanceof HTMLElement && this.view.remove();

  this.Layers?.forEach((entry) => this.removeLayer(entry));

  const { mapview } = this.layer;

  // An interaction started from an entry of the location can't be completed once the location is removed.
  if (mapview.interaction?.location === this) {
    const interaction = mapview.interaction;
    interaction.finish?.();

    // The finish method didn't delete its interaction.
    if (mapview.interaction === interaction) delete mapview.interaction;
  }

  // Interactions which don't belong to the location are kept, eg. a plugin interaction or the edit of another location.
  !mapview.interaction && mapview.interactions.highlight();

  // Reload the layer if possible.
  this.layer?.reload?.();

  this.removeCallbacks?.forEach((fn) => typeof fn === 'function' && fn(this));
}

/**
@function confirmUpdate
@async
@this location

@description
The method checks for unsaved changes in the location infoj entries.

A confirm dialog is presented if unsaved changes are detected.

Confirming the dialog will call the location update method with the provided callback param. The method will return true in this case.

null will be returned if the user cancels the confirm dialog.

@param {function} [callback] The callback function overrides the default location updateCallbacks.

@return {Promise<true|null>} Returns true after the location update has been executed. Returns null if the update is cancelled.
*/
async function confirmUpdate(callback) {
  // Check other infoj entries for unsaved changed.
  const unsavedChanges = this.infoj.some(
    (entry) => entry.newValue !== undefined,
  );

  if (unsavedChanges) {
    const confirmUpdate = await mapp.utils.confirm({
      text: mapp.dictionary.location_save_changes,
    });

    if (confirmUpdate) {
      await this.update(callback);
      return true;
    } else {
      return null;
    }
  }
}

/**
@function update
@async
@this location

@description
The update method will abort if some of the location.infoj entries is invalid.

JSON newValues are created for any json or jsonb type entries in the location.infoj array.

An xhr POST request with all newValues is passed to location_update query template.

infoj entry values are set to the newValues after a successful update.

Dependent fields for updated entries is an array of fields that is passed to the syncFields method, to retrieve the updated values from the location.

These dependents fields are reloaded with the updated values from the location.

Dependent layers is an array of layer keys that will be reloaded after the update.

A callback function can be provided to override the execution of methods in the location updateCallbacks array. This allows to provide a function to render the location view without changing the editing state and execute a modify or draw interaction from a geometry entry.

Updates of a location are serialized. An update called while another update is pending waits for the pending update to complete before the newValues are collected. An older update response can therefore not overwrite a value saved by a newer update, and the update requests are executed in the order the updates were called.

The location view is locked from the call of the update method until the update has completed, including the wait for a pending update and the update callbacks.

@param {function} [callback] The callback function overrides the default location updateCallbacks.
@returns {Promise<Error|undefined>} Resolves once the update has completed.
*/
function update(callback) {
  const release = this.lock('location_update');

  // Chain the update to the completion of any pending location update.
  const pending = (this.updatePending ?? Promise.resolve())
    .then(() => updateLocation.call(this, callback))
    .finally(release);

  // A failed update must not block subsequent updates.
  this.updatePending = pending.catch(() => {});

  return pending;
}

/**
@function updateLocation
@async
@this location

@description
Executes the location update described in the update method. The updateLocation method must only be called by the update method which serializes updates of the location.

@param {function} [callback] The callback function overrides the default location updateCallbacks.
@returns {Promise<Error|undefined>}
*/
async function updateLocation(callback) {
  if (this.infoj.some((entry) => entry.invalid)) {
    mapp.utils.alert({ text: mapp.dictionary.invalid_entry_value });
    return new Error('Unable to update.');
  }

  // Create newValue for jsonb entries.
  this.infoj
    .filter((entry) => entry.jsonb_key)
    .filter((entry) => entry.jsonb_field)
    .filter((entry) => entry.newValue !== undefined)
    .forEach((entry) => {
      entry.newValue = {
        jsonb: {
          [entry.jsonb_field]: {
            [entry.jsonb_key]: entry.newValue,
          },
        },
      };
    });

  // Create newValue on json_field entries.
  this.infoj
    .filter((entry) => entry.json_field)
    .filter((entry) => entry.json_key)
    .filter((entry) => entry.newValue !== undefined)
    .forEach((entry) => {
      const fieldEntry = this.infoj.find(
        (_entry) => _entry.field === entry.json_field,
      );

      fieldEntry.newValue ??= fieldEntry.value || {};

      fieldEntry.newValue[entry.json_key] = entry.newValue;

      delete entry.newValue;
    });

  // Snapshot the entries and the values which are sent with the update request.
  // A newValue set while the request is pending must not be marked as saved.
  // It is sent by the next update, which waits for this update to complete.
  const updated = this.infoj
    .filter((entry) => entry.newValue !== undefined)
    .map((entry) => [entry, entry.newValue]);

  // Shortcircuit if no update is required.
  if (!updated.length) return;

  // Map newValues from the snapshot of entries sent with the update request.
  const newValues = Object.fromEntries(
    updated.map(([entry, newValue]) => [entry.field, newValue]),
  );

  const paramString = mapp.utils.paramString({
    id: this.id,
    layer: this.layer.key,
    locale: this.layer.mapview.locale.key,
    table: this.table,
    template: this.updateTemplate,
  });

  const location_update = await mapp.utils.xhr({
    body: JSON.stringify(newValues),
    method: 'POST',
    url: `${this.layer.mapview.host}/api/query?${paramString}`,
  });

  if (location_update instanceof Error) {
    mapp.utils.alert({ text: mapp.dictionary.location_update_failed });
    return;
  }

  // Assign the values sent with the request from the snapshot, not the current
  // infoj newValues which may have changed while the request was pending.
  const dependents = updated
    .flatMap(([entry, newValue]) => {
      // Update entry.value with the value which was sent.
      entry.value = newValue;

      // Only clear newValue if it is still the value which was sent. A newValue
      // changed while the request was pending is kept as an unsaved change.
      if (entry.newValue === newValue) delete entry.newValue;

      // Iterate through the dependents_layers array
      if (Array.isArray(entry.dependents_layers)) {
        entry.dependents_layers.forEach((layer) => {
          // Find the layer in mapview.
          const mapview_layer = entry.location.layer.mapview.layers[layer];

          // If the layer exists, reload it.
          if (mapview_layer) mapview_layer.reload();
        });
      }

      return entry.dependents;
    })
    // Filter out undefined values from the flattened dependents.
    .filter((dependents) => dependents !== undefined);

  // sync dependent fields
  if (dependents.length) await this.syncFields([...new Set(dependents)]);

  // Reload layer.
  this.layer.reload();

  // Restore the highlight interaction if no interaction is current.
  // A current interaction is not finished by the update, eg. a plugin interaction, the edit of another location, or an edit of this location started while the update was pending.
  const { mapview } = this.layer;
  if (!mapview.interaction) mapview.interactions.highlight();

  if (typeof callback === 'function') {
    callback(this);
    return;
  }

  // Execute update callbacks.
  this.updateCallbacks?.forEach((fn) => typeof fn === 'function' && fn(this));
}

// The counter for the unique keys of location locks.
let lockKey = 0;

/**
@function lock
@this location

@description
The lock method locks the location view until the returned release function is called.

Every lock is stored in the location.locks object with a unique key. The value is the id param, which names the holder of the lock, eg. `location_update`. The id does not need to be unique: two locks with the same id are separate locks, each released by its own release function.

The location view stays locked until every lock has been released. A locked location view is inert, which blocks pointer and keyboard input including an element which has focus, and has the `disabled` class for the style.

Async operations which must prevent edits of the location, eg. requests which update or replace location values, must hold a lock instead of toggling the `disabled` class of the location view. A render of the location view, or another operation completing, does not release the lock.

```js
const release = location.lock('my_plugin');
try {
  await request();
} finally {
  release();
}
```

@param {string} [id] The id of the lock holder. Defaults to the unique key of the lock.
@returns {function} The {@link module:/location/decorate~release} function for the lock.
*/
function lock(id) {
  const location = this;

  const key = `lock_${++lockKey}`;

  location.locks[key] = id ?? key;

  location.lockView();

  /**
  @function release

  @description
  The release function is returned by the location.lock() method for the lock it has taken.

  The lock is deleted from the location.locks object and the lock state is applied to the location view. The view is enabled if no other lock is held.

  The release function releases only the lock it was returned for. A lock which has already been released is not released again.
  */
  function release() {
    if (!Object.hasOwn(location.locks, key)) return;

    delete location.locks[key];

    location.lockView();
  }

  return release;
}

/**
@function lockView
@this location

@description
Applies the lock state of the location to the location view. The view is inert and has the `disabled` class while the location has a lock which has not been released, and is enabled otherwise.

The location view render calls the lockView method, so that a render neither releases a held lock nor keeps a view disabled without one.
*/
function lockView() {
  if (!this.view) return;

  const locked = Object.keys(this.locks ?? {}).length > 0;

  this.view.inert = locked;

  this.view.classList.toggle('disabled', locked);
}

/**
@function syncFields
@async
@this location

@description
The syncFields method sends a parameterised query to the location_get query template. The fields parameter will be populated from the fields params argument.

Values of the location [this] infoj entry matching the fields will be updated with values from the query response.

@param {array} fields
*/
async function syncFields(fields) {
  // fields must be an array
  if (!Array.isArray(fields)) {
    fields = [fields];
  }

  const response = await mapp.utils.xhr(
    `${this.layer.mapview.host}/api/query?` +
      mapp.utils.paramString({
        fields: fields.join(),
        id: this.id,
        layer: this.layer.key,
        locale: this.layer.mapview.locale.key,
        table: this.table,
        template: 'location_get',
      }),
  );

  // Return if response is falsy or error.
  if (!response || response instanceof Error) {
    console.warn(
      'No data returned from location_get request using ID:',
      this.id,
    );
    return;
  } else if (Array.isArray(response)) {
    console.warn(
      `Location response returned more than one record for Layer: ${this.layer.key}.`,
    );
    return;
  }

  this.infoj
    .filter((entry) => response[entry.field] !== undefined)
    .forEach((entry) => {
      entry.value = response[entry.field];
    });
}

/**
@function flyTo
@async
@this location

@description
Centers the mapview arround the outermost extent of a location, this will also adhere to the maximum
zoom level specified on the layer.

The greatest extent of these is used in {@link module:/mapview/fitView}.

@param {integer} [maxZoom] The maximum zoom level of the layer.
*/
async function flyTo(maxZoom) {
  const flyToExtent = await this.getExtent();

  flyToExtent &&
    this.layer.mapview.fitView(flyToExtent, {
      maxZoom,
    });
}

/**
@function removeLayer
@this location

@description
The location method removes an OL layer from the locations mapview and Layers array.

A pending reload request of the entry is cancelled and the loading of the entry is resolved before the OL layer is deleted. The response of a cancelled request is discarded by the layer.reload() method and will neither set the layer source nor end the loading of the removed layer.
*/
function removeLayer(entry) {
  if (!entry.L) return;

  this.Layers = this.Layers.filter(
    (layer) => layer.L.ol_uid !== entry.L.ol_uid,
  );

  // Cancel a pending reload of the entry layer.
  clearTimeout(entry.timeout);
  delete entry.request;

  // Resolve the loading of the entry layer for pending source loaders to complete.
  entry.loading?.resolve?.();
  delete entry.loading;

  this.layer.mapview.Map.removeLayer(entry.L);
  delete entry.L;
}

async function trash() {
  const confirm = await mapp.utils.confirm({
    text: mapp.dictionary.confirm_delete,
  });

  if (!confirm) return;

  await mapp.utils.xhr(
    `${this.layer.mapview.host}/api/query?` +
      mapp.utils.paramString({
        id: this.id,
        layer: this.layer.key,
        locale: this.layer.mapview.locale.key,
        table: this.table,
        template: 'location_delete',
      }),
  );

  this.remove();
}

/**
@function removeEdits
@this location

@description
The method parses the location infoj entries deletes newValue properties of each entry and assigns the edit property as _edit which makes edits unvailable for this location.
*/
function removeEdits() {
  // Iterate through the location.infoj entries.
  this.infoj.forEach((entry) => {
    if (!entry.edit) return;

    // Remove newValue
    // Unsaved edits will be lost.
    delete entry.newValue;

    // Change edit key to _edit
    entry._edit = entry.edit;
    delete entry.edit;
  });
}

/**
@function removeEdits
@this location

@description
The method parses the location infoj entries and assigns the _edit property of each entry as edit property to enable location edits.
*/
function restoreEdits() {
  // Restore edit in infoj entries
  this.infoj.forEach((entry) => {
    if (!entry._edit) return;

    entry.edit = entry._edit;
    delete entry._edit;
  });
}

/**
@function getExtent
@async
@this location

@description
The method iterates over the location Layers and calculates the overall extent returned from the individual extent methods.

@returns {Promise<Array>} The overall extent returned from the Extents methods.
*/
async function getExtent() {
  const overall_extent = ol.extent.createEmpty();

  for (const entry of this.Layers) {
    if (!entry.display) continue;

    //await extent function if it is one
    const extent = await entry.getExtent();

    //extend the extent to create the greates one
    Array.isArray(extent) && ol.extent.extend(overall_extent, extent);
  }

  return !overall_extent.every((val) => Number.isFinite(Number(val)))
    ? null
    : overall_extent;
}
