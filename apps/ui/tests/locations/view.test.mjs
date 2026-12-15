import { describe, expect, it, vi } from 'vitest';
import {
  entry,
  getRecord,
  LIDL,
  lidlLocation,
  scratchLocation,
} from '../helpers.mjs';

/**
Returns a header button of the location view by its title.
*/
function button(location, title) {
  return location.view.querySelector(`.header button[title="${title}"]`);
}

/**
Returns the input of a text entry in the location view.
*/
function input(location, field) {
  return entry(location, field).node.querySelector('input[type=text]');
}

/**
Types a value into the input of a text entry.
*/
function type(location, field, value) {
  const el = input(location, field);

  el.value = value;

  el.dispatchEvent(new KeyboardEvent('keyup'));
}

/**
Resolves after the updateInfo event of the location view.
*/
function updateInfo(location) {
  return new Promise((resolve) =>
    location.view.addEventListener('updateInfo', resolve, { once: true }),
  );
}

/**
Holds the location update POST request until the returned resolve method is called. Other requests are sent.

The returned sent method resolves once the update request has been sent, after the update has collected the newValues.
*/
function holdUpdateRequest() {
  const xhr = mapp.utils.xhr;

  const request = Promise.withResolvers();

  const posts = [];

  vi.spyOn(mapp.utils, 'xhr').mockImplementation((params) => {
    if (params?.method !== 'POST') return xhr(params);

    posts.push(params);

    return request.promise.then(() => xhr(params));
  });

  return {
    resolve: request.resolve,
    sent: () => vi.waitFor(() => expect(posts.length).toBe(1)),
  };
}

/**
Gets a scratch location with toggleLocationViewEdits and an editable geometry entry.
*/
function geometryEditLocation() {
  return scratchLocation((layers) => {
    layers.scratch_location.toggleLocationViewEdits = true;

    const geom = layers.scratch_location.infoj.find(
      (entry) => entry.field === 'geom',
    );
    geom.type = 'geometry';
    geom.edit = {};
  });
}

/**
Switches the location edits on and starts a modify of the geometry entry. Returns the geometry entry.
*/
async function startModify(location, mapview) {
  location.editToggle.click();

  await vi.waitFor(() => expect(input(location, 'name')).toBeTruthy());

  const geom = entry(location, 'geom');

  geom.edit.modify_btn.click();

  await vi.waitFor(() => expect(mapview.interaction?.location).toBe(location));

  return geom;
}

/**
Awaits the highlight interaction which the geometry entry restores 400ms after a cancelled modify, and finishes it. The timeout would otherwise start the highlight on the map of the next test.
*/
async function finishRestoredHighlight(mapview) {
  await vi.waitFor(() => expect(mapview.interaction?.type).toBe('highlight'));

  mapview.interaction.finish();
}

describe('ui/locations/view', () => {
  it('creates an expanded drawer with the record symbol and colour', async () => {
    const { location } = await lidlLocation();

    expect(location.view.dataset.id).toBe(`location-retail_points-${LIDL}`);
    expect(location.view.classList).toContain('location-view');
    expect(location.view.classList).toContain('expanded');
    expect(location.view.querySelector('.header h2').textContent).toBe('A');
    expect(location.view.querySelector('.header').style.borderBottom).toBe(
      '3px solid rgb(46, 111, 158)',
    );
    expect(location.viewEntries.parentElement).toBe(location.view);
    expect(location.viewEntries.classList).toContain('location-view-grid');
  });

  it('creates the zoom, save and remove buttons in the header', async () => {
    const { location } = await lidlLocation();

    // The location has a pin entry with a value.
    expect(button(location, mapp.dictionary.location_zoom)).toBeTruthy();
    expect(button(location, mapp.dictionary.location_remove)).toBeTruthy();
    expect(button(location, mapp.dictionary.location_save).style.display).toBe(
      'none',
    );

    // The layer is not configured for location edits.
    expect(button(location, mapp.dictionary.location_delete)).toBeNull();
    expect(location.editToggle).toBeUndefined();
  });

  it('adds the value of the locationHeader entry to the header', async () => {
    const { location } = await lidlLocation((layers) => {
      layers.retail_points.infoj.find(
        (entry) => entry.field === 'store_name',
      ).locationHeader = true;
    });

    expect(location.view.querySelector('.header h2').textContent).toBe(
      'Lidl Walworth Road - (A)',
    );
  });

  it('flies to the location with the zoom button', async () => {
    const { location } = await lidlLocation();

    const flyTo = vi.spyOn(location, 'flyTo').mockImplementation(() => {});

    button(location, mapp.dictionary.location_zoom).click();

    expect(flyTo).toHaveBeenCalledTimes(1);
  });

  it('removes the location with the remove button', async () => {
    const { layer, location, mapview } = await lidlLocation();

    const confirm = vi.spyOn(mapp.ui.elements, 'confirm');

    button(location, mapp.dictionary.location_remove).click();

    await vi.waitFor(() => expect(location.view.isConnected).toBe(false));

    await layer.loading;

    // The location has no unsaved changes to confirm.
    expect(confirm).not.toHaveBeenCalled();
    expect(mapview.locations[location.hook]).toBeUndefined();

    confirm.mockRestore();
  });

  it('displays the save button for a changed value', async () => {
    const { location } = await scratchLocation();

    const save = button(location, mapp.dictionary.location_save);

    type(location, 'name', 'Changed');

    expect(entry(location, 'name').newValue).toBe('Changed');
    expect(entry(location, 'name').node.classList).toContain('val-changed');
    expect(save.style.display).toBe('inline-block');

    type(location, 'name', 'Scratch');

    // The newValue is the current value.
    expect(entry(location, 'name').newValue).toBeUndefined();
    expect(entry(location, 'name').node.classList).not.toContain('val-changed');
    expect(save.style.display).toBe('none');
  });

  it('does not display the save button with an invalid entry', async () => {
    const { location } = await scratchLocation();

    entry(location, 'category').invalid = true;

    type(location, 'name', 'Changed');

    expect(button(location, mapp.dictionary.location_save).style.display).toBe(
      'none',
    );
  });

  it('calls the valChangeMethod of an entry', async () => {
    const { location } = await scratchLocation();

    const valChangeMethod = vi.fn();

    entry(location, 'name').valChangeMethod = valChangeMethod;

    type(location, 'name', 'Changed');

    expect(valChangeMethod).toHaveBeenCalledWith(entry(location, 'name'));
    expect(entry(location, 'name').node.classList).not.toContain('val-changed');
  });

  it('updates the record and renders the view with the save button', async () => {
    const { layer, location } = await scratchLocation();

    const save = button(location, mapp.dictionary.location_save);

    type(location, 'name', 'Saved');

    const updated = updateInfo(location);

    save.click();

    // The view is locked during the update.
    expect(location.view.inert).toBe(true);
    expect(location.view.classList).toContain('disabled');

    await updated;

    await layer.loading;

    expect((await getRecord(layer, location.id)).name).toBe('Saved');
    expect(Object.keys(location.locks)).toHaveLength(0);
    expect(location.view.inert).toBe(false);
    expect(location.view.classList).not.toContain('disabled');
    expect(save.style.display).toBe('none');

    // The view entries are rendered with the updated values.
    expect(location.viewEntries.isConnected).toBe(true);
    expect(input(location, 'name').value).toBe('Saved');
    expect(entry(location, 'name').node.classList).not.toContain('val-changed');

    // The name_upper entry is a dependent of the name entry.
    expect(
      entry(location, 'name_upper')
        .node.querySelector('.val')
        .textContent.trim(),
    ).toBe('SAVED');
  });

  // https://github.com/GEOLYTIX/xyz/issues/3070: a render of the location view removed the disabled class while an update was pending.
  it('keeps the view locked when it is rendered during an update', async () => {
    const { layer, location } = await scratchLocation();

    type(location, 'name', 'Locked');

    const { resolve } = holdUpdateRequest();

    const updated = updateInfo(location);

    button(location, mapp.dictionary.location_save).click();

    // Another operation renders the view while the update is pending.
    location.view.dispatchEvent(new Event('render'));

    expect(location.view.inert).toBe(true);
    expect(location.view.classList).toContain('disabled');

    // The entries of the locked view are rendered.
    expect(input(location, 'name')).toBeTruthy();

    resolve();

    await updated;

    await layer.loading;

    expect(location.view.inert).toBe(false);
    expect(location.view.classList).not.toContain('disabled');
    expect((await getRecord(layer, location.id)).name).toBe('Locked');
  });

  it('applies a lock taken before the view is created', async () => {
    const { location } = await scratchLocation();

    const release = location.lock('test');

    // Create a new view for the locked location.
    mapp.ui.locations.view(location);

    expect(location.view.inert).toBe(true);
    expect(location.view.classList).toContain('disabled');

    // The entries of the view are created.
    expect(input(location, 'name')).toBeTruthy();

    release();

    expect(location.view.inert).toBe(false);
  });

  it('enables a view which is disabled without a lock when it is rendered', async () => {
    const { location } = await scratchLocation();

    location.view.classList.add('disabled');

    location.view.dispatchEvent(new Event('render'));

    expect(location.view.classList).not.toContain('disabled');
    expect(location.view.inert).toBe(false);
  });

  it('displays the save button for a value which is unsaved after an update', async () => {
    const { layer, location } = await scratchLocation();

    type(location, 'name', 'Saved');

    const { resolve, sent } = holdUpdateRequest();

    const updated = updateInfo(location);

    button(location, mapp.dictionary.location_save).click();

    await sent();

    // A plugin sets a newValue while the update request is pending.
    entry(location, 'size').newValue = 7;

    resolve();

    await updated;

    await layer.loading;

    expect(entry(location, 'size').newValue).toBe(7);
    expect(button(location, mapp.dictionary.location_save).style.display).toBe(
      'inline-block',
    );
  });

  it('confirms the removal of a location with unsaved changes', async () => {
    const { layer, location, mapview } = await scratchLocation();

    const confirm = vi
      .spyOn(mapp.ui.elements, 'confirm')
      .mockImplementation(async () => false);

    type(location, 'name', 'Unsaved');

    button(location, mapp.dictionary.location_remove).click();

    await vi.waitFor(() =>
      expect(confirm).toHaveBeenCalledWith({
        text: mapp.dictionary.location_close_without_save,
      }),
    );

    // The location is not removed if the confirm is cancelled.
    expect(mapview.locations[location.hook]).toBe(location);
    expect(location.view.isConnected).toBe(true);

    confirm.mockImplementation(async () => true);

    button(location, mapp.dictionary.location_remove).click();

    await vi.waitFor(() => expect(location.view.isConnected).toBe(false));

    await layer.loading;

    expect(mapview.locations[location.hook]).toBeUndefined();
    expect((await getRecord(layer, location.id)).name).toBe('Scratch');

    confirm.mockRestore();
  });

  it('deletes the record of the location with the delete button', async () => {
    const { layer, location, mapview } = await scratchLocation((layers) => {
      layers.scratch_location.deleteLocation = true;
    });

    const confirm = vi
      .spyOn(mapp.utils, 'confirm')
      .mockImplementation(async () => true);

    button(location, mapp.dictionary.location_delete).click();

    await vi.waitFor(() => expect(location.view.isConnected).toBe(false));

    await layer.loading;

    expect(mapview.locations[location.hook]).toBeUndefined();
    expect(await getRecord(layer, location.id)).toBeNull();

    confirm.mockRestore();
  });

  describe('toggleLocationViewEdits', () => {
    it('toggles the edits of the location entries', async () => {
      const { location } = await scratchLocation((layers) => {
        layers.scratch_location.toggleLocationViewEdits = true;
      });

      expect(location.editToggle.parentElement).toBe(
        location.view.querySelector('.header'),
      );
      expect(location.editToggle.classList).not.toContain('toggle-on');

      // The entry edits are removed from a location which is not new.
      expect(input(location, 'name')).toBeNull();
      expect(
        entry(location, 'name').node.querySelector('.val').textContent.trim(),
      ).toBe('Scratch');

      location.editToggle.click();

      await vi.waitFor(() =>
        expect(location.editToggle.classList).toContain('toggle-on'),
      );

      expect(input(location, 'name').value).toBe('Scratch');

      location.editToggle.click();

      await vi.waitFor(() =>
        expect(location.editToggle.classList).not.toContain('toggle-on'),
      );

      expect(input(location, 'name')).toBeNull();
    });

    it('toggles the edits off after an update', async () => {
      const { layer, location } = await scratchLocation((layers) => {
        layers.scratch_location.toggleLocationViewEdits = true;
      });

      location.editToggle.click();

      await vi.waitFor(() => expect(input(location, 'name')).toBeTruthy());

      type(location, 'name', 'Toggled');

      const updated = updateInfo(location);

      button(location, mapp.dictionary.location_save).click();

      await updated;

      await layer.loading;

      expect(location.editToggle.classList).not.toContain('toggle-on');
      expect(input(location, 'name')).toBeNull();
      expect(
        entry(location, 'name').node.querySelector('.val').textContent.trim(),
      ).toBe('Toggled');
    });

    // https://github.com/GEOLYTIX/xyz/issues/3070: the updateInfo handler removed the edits after an update, discarding a newValue which was set while the update was pending.
    it('keeps the edits of a value set while an update is pending', async () => {
      const { layer, location } = await scratchLocation((layers) => {
        layers.scratch_location.toggleLocationViewEdits = true;
      });

      location.editToggle.click();

      await vi.waitFor(() => expect(input(location, 'name')).toBeTruthy());

      type(location, 'name', 'Toggled');

      const { resolve, sent } = holdUpdateRequest();

      const updated = updateInfo(location);

      button(location, mapp.dictionary.location_save).click();

      await sent();

      // A plugin sets a newValue while the update request is pending.
      entry(location, 'size').newValue = 7;

      resolve();

      await updated;

      await layer.loading;

      // The unsaved value is kept with editing toggled on and the save button displayed.
      expect(entry(location, 'size').newValue).toBe(7);
      expect(location.editToggle.classList).toContain('toggle-on');
      expect(input(location, 'name').value).toBe('Toggled');
      expect(
        button(location, mapp.dictionary.location_save).style.display,
      ).toBe('inline-block');

      expect((await getRecord(layer, location.id)).name).toBe('Toggled');
    });

    // The updateInfo handler removed the edits after the save of another field while the location geometry was modified. The modify callback then threw reading entry.edit.modify_btn.
    it('keeps the edits while a geometry of the location is modified', async () => {
      const { layer, location, mapview } = await geometryEditLocation();

      const geom = await startModify(location, mapview);

      const modify = mapview.interaction;

      type(location, 'name', 'Modifying');

      const updated = updateInfo(location);

      button(location, mapp.dictionary.location_save).click();

      await updated;

      await layer.loading;

      // Editing stays on while the modify interaction of the location is current.
      expect(location.editToggle.classList).toContain('toggle-on');
      expect(geom.edit.modify_btn).toBeTruthy();
      expect(mapview.interaction).toBe(modify);

      // Cancelling the modify calls the geometry entry callback.
      expect(() => modify.finish()).not.toThrow();

      expect(geom.edit.modify_btn.classList).not.toContain('active');
      expect(mapview.interaction).not.toBe(modify);

      await finishRestoredHighlight(mapview);
    });

    it('keeps the modify button active through a render and cancels the modify on click', async () => {
      const { layer, location, mapview } = await geometryEditLocation();

      const geom = await startModify(location, mapview);

      const modify = mapview.interaction;

      const modifyStarted = vi.spyOn(mapview.interactions, 'modify');

      type(location, 'name', 'Modifying');

      const updated = updateInfo(location);

      button(location, mapp.dictionary.location_save).click();

      await updated;

      await layer.loading;

      // The location view is rendered again.
      location.view.dispatchEvent(new Event('render'));

      expect(mapview.interaction).toBe(modify);
      expect(geom.edit.modify_btn.isConnected).toBe(true);
      expect(geom.edit.modify_btn.classList).toContain('active');

      // A click on the button cancels the modify and does not restart it.
      geom.edit.modify_btn.click();

      expect(modify.finished).toBe(true);
      expect(mapview.interaction).not.toBe(modify);
      expect(modifyStarted).not.toHaveBeenCalled();
      expect(geom.edit.modify_btn.classList).not.toContain('active');

      // The cancel restores the highlight at once. The highlight is finished after the 400ms timeout of the modify callback, which would otherwise start the highlight on the map of the next test.
      expect(mapview.interaction?.type).toBe('highlight');

      await new Promise((resolve) => setTimeout(resolve, 450));

      mapview.interaction.finish();
    });

    // Switching the edits off removed the entry edit while the location geometry was modified. The modify callback then threw reading entry.edit.modify_btn.
    it('finishes a geometry modify of the location when the edits are switched off', async () => {
      const { location, mapview } = await geometryEditLocation();

      const geom = await startModify(location, mapview);

      const modify = mapview.interaction;

      location.editToggle.click();

      await vi.waitFor(() =>
        expect(location.editToggle.classList).not.toContain('toggle-on'),
      );

      // The modify without changes is finished without a confirm.
      expect(modify.finished).toBe(true);
      expect(mapview.interaction).not.toBe(modify);
      expect(geom.edit).toBeUndefined();
      expect(geom._edit.modify_btn.classList).not.toContain('active');
      expect(input(location, 'name')).toBeNull();

      await finishRestoredHighlight(mapview);
    });

    it('keeps the edits if the discard of a modified geometry is cancelled', async () => {
      const { location, mapview } = await geometryEditLocation();

      await startModify(location, mapview);

      const modify = mapview.interaction;

      modify.changed = true;

      const confirm = Promise.withResolvers();
      vi.spyOn(mapp.utils, 'confirm').mockReturnValue(confirm.promise);

      location.editToggle.click();

      await vi.waitFor(() => expect(mapp.utils.confirm).toHaveBeenCalled());

      confirm.resolve(false);
      await confirm.promise;
      await Promise.resolve();

      expect(location.editToggle.classList).toContain('toggle-on');
      expect(mapview.interaction).toBe(modify);
      expect(input(location, 'name')).toBeTruthy();

      modify.changed = false;
      modify.finish();

      await finishRestoredHighlight(mapview);
    });

    it('switches the edits off once the discard of a modified geometry is confirmed', async () => {
      const { location, mapview } = await geometryEditLocation();

      const geom = await startModify(location, mapview);

      const modify = mapview.interaction;

      modify.changed = true;

      vi.spyOn(mapp.utils, 'confirm').mockResolvedValue(true);

      location.editToggle.click();

      await vi.waitFor(() =>
        expect(location.editToggle.classList).not.toContain('toggle-on'),
      );

      expect(modify.finished).toBe(true);
      expect(geom.edit).toBeUndefined();
      expect(input(location, 'name')).toBeNull();

      await finishRestoredHighlight(mapview);
    });

    it('removes the edits without a toggle for a false flag', async () => {
      const { location } = await scratchLocation((layers) => {
        layers.scratch_location.toggleLocationViewEdits = false;
      });

      expect(location.editToggle).toBeUndefined();
      expect(input(location, 'name')).toBeNull();
    });
  });
});
