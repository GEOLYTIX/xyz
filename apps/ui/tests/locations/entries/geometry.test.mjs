import { describe, expect, it, vi } from 'vitest';
import { stubEntry } from './_helpers.mjs';

const { geometry } = mapp.ui.locations.entries;

/**
Creates a geometry entry with an api method which resolves or rejects when the test calls the returned request methods. The stub location is decorated to lock its view.
*/
function apiEntry(params) {
  const request = Promise.withResolvers();

  const { entry, location } = stubEntry({
    api: () => request.promise,
    type: 'geometry',
    ...params,
  });

  mapp.location.decorate(location);

  geometry(entry);

  return { entry, location, request };
}

describe('ui/locations/entries/geometry', () => {
  describe('show', () => {
    it('locks the location view while a blocking entry awaits the api', async () => {
      const { entry, location, request } = apiEntry({ blocking: true });

      const show = entry.show();

      expect(Object.values(location.locks)).toEqual(['geometry_api']);
      expect(location.view.inert).toBe(true);
      expect(location.view.classList).toContain('disabled');

      request.resolve();

      await show;

      expect(Object.keys(location.locks)).toHaveLength(0);
      expect(location.view.inert).toBe(false);
      expect(location.view.classList).not.toContain('disabled');
    });

    it('releases the lock of a blocking entry if the api throws', async () => {
      const { entry, location, request } = apiEntry({ blocking: true });

      const show = entry.show();

      request.reject(new Error('api'));

      await expect(show).rejects.toThrow('api');

      expect(Object.keys(location.locks)).toHaveLength(0);
      expect(location.view.inert).toBe(false);
    });

    it('does not lock the location view for a non-blocking entry', async () => {
      const { entry, location, request } = apiEntry();

      const show = entry.show();

      expect(Object.keys(location.locks)).toHaveLength(0);

      request.resolve();

      await show;

      // A value is not assigned by the api, which disables the entry.
      expect(entry.disabled).toBe(true);
    });
  });

  describe('modify', () => {
    /**
    Creates a geometry entry with a value and edit config. The stub mapview records the interactions started from the entry. The finish method returns the finished param, false if the user must confirm to cancel the current interaction.
    */
    function modifyEntry({ finished = true, interaction } = {}) {
      const { entry, location } = stubEntry({
        type: 'geometry',
        value: { type: 'Point', coordinates: [0, 0] },
        edit: {},
        hideHelp: true,
        show: vi.fn(),
      });

      const mapview = {
        interaction,
        interactions: {
          finish: vi.fn(() => finished),
          highlight: vi.fn(),
          modify: vi.fn((params) => {
            mapview.interaction = { finish: vi.fn(), ...params };
          }),
        },
        Map: { removeLayer: vi.fn() },
      };

      location.layer.mapview = mapview;
      location.confirmUpdate = vi.fn(async () => undefined);

      entry.L = new ol.layer.Vector({
        source: new ol.source.Vector({
          features: [new ol.Feature(new ol.geom.Point([0, 0]))],
        }),
      });

      geometry(entry);

      return { entry, location, mapview };
    }

    it('assigns the modify interaction to the location and entry', async () => {
      const { entry, location, mapview } = modifyEntry();

      entry.edit.modify_btn.click();

      await vi.waitFor(() =>
        expect(mapview.interactions.modify).toHaveBeenCalled(),
      );

      expect(mapview.interaction.location).toBe(location);
      expect(mapview.interaction.entry).toBe(entry);
      expect(entry.edit.modify_btn.classList).toContain('active');
    });

    it('starts the modify interaction once the cancel of the current interaction is confirmed', async () => {
      const { entry, mapview } = modifyEntry({ finished: false });

      entry.edit.modify_btn.click();

      await vi.waitFor(() =>
        expect(mapview.interactions.finish).toHaveBeenCalled(),
      );

      // The modify is not started while the confirm dialog is shown.
      expect(mapview.interactions.modify).not.toHaveBeenCalled();
      expect(entry.edit.modify_btn.classList).not.toContain('active');

      // The finishCurrent method calls the retry once the dialog is confirmed.
      mapview.interactions.finish.mockReturnValue(true);
      mapview.interactions.finish.mock.calls[0][0]();

      await vi.waitFor(() =>
        expect(mapview.interactions.modify).toHaveBeenCalled(),
      );

      expect(entry.edit.modify_btn.classList).toContain('active');
    });

    it('cancels the modify interaction of the location without a confirm', async () => {
      const { entry, mapview } = modifyEntry();

      entry.edit.modify_btn.click();

      await vi.waitFor(() =>
        expect(mapview.interactions.modify).toHaveBeenCalled(),
      );

      const interaction = mapview.interaction;

      // A modify with changes.
      interaction.changed = true;

      // Toggle off the modify button.
      entry.edit.modify_btn.click();

      expect(interaction.finish).toHaveBeenCalledTimes(1);
      expect(mapview.interactions.highlight).toHaveBeenCalledTimes(1);
    });

    it('keeps the modify button active if the location view is rendered while the geometry is modified', async () => {
      const { entry, mapview } = modifyEntry();

      entry.edit.modify_btn.click();

      await vi.waitFor(() =>
        expect(mapview.interactions.modify).toHaveBeenCalled(),
      );

      const interaction = mapview.interaction;

      const modify_btn = entry.edit.modify_btn;

      // The entry elements are recreated if the location view is rendered after the entry elements were deleted, eg. by an update of another geometry entry.
      delete entry.elements;
      geometry(entry);

      expect(entry.edit.modify_btn).not.toBe(modify_btn);
      expect(entry.edit.modify_btn.classList).toContain('active');

      // Toggle off the modify button from the new location view.
      entry.edit.modify_btn.click();

      // The modify interaction is cancelled and not restarted.
      expect(interaction.finish).toHaveBeenCalledTimes(1);
      expect(mapview.interactions.modify).toHaveBeenCalledTimes(1);
      expect(entry.edit.modify_btn.classList).not.toContain('active');
    });

    it('does not show the entry geometry if the location view is rendered while the geometry is modified', () => {
      const { entry, mapview } = modifyEntry();

      entry.display = true;

      // The entry geometry is modified.
      mapview.interaction = { entry };

      geometry(entry);

      expect(entry.show).not.toHaveBeenCalled();

      // The entry geometry is shown once the modify has finished.
      delete mapview.interaction;

      geometry(entry);

      expect(entry.show).toHaveBeenCalledTimes(1);
    });
  });
});
