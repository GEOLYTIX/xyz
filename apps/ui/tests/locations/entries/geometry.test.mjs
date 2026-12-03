import { describe, expect, it } from 'vitest';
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
});
