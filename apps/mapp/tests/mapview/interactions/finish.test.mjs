import { describe, expect, it, onTestFinished, vi } from 'vitest';
import finishCurrent from '../../../lib/mapview/interactions/finish.mjs';
import { createMapview, getLocale } from '../../helpers.mjs';

/**
Creates the smoke mapview without layers.
*/
async function mapview() {
  const locale = await getLocale('smoke');

  return createMapview(locale, { lat: 51.5, lng: -0.1, z: 10 });
}

describe('mapview interactions finish', () => {
  it('does nothing without a current interaction', async () => {
    const view = await mapview();

    delete view.interaction;

    expect(finishCurrent(view)).toBe(true);

    expect(view.interaction).toBeUndefined();
  });

  it('deletes an interaction which does not delete itself on finish', async () => {
    const view = await mapview();

    const finish = vi.fn();

    view.interaction = { finish };

    finishCurrent(view);

    expect(finish).toHaveBeenCalledTimes(1);
    expect(view.interaction).toBeUndefined();
  });

  // https://github.com/GEOLYTIX/xyz/issues/3179: an interaction started synchronously by the callback of the finished interaction is finished before the new interaction is assigned.
  it('finishes an interaction started by the callback of the current interaction', async () => {
    const view = await mapview();

    const highlightFinished = vi.fn();

    const Feature = new ol.Feature(new ol.geom.Point([0, 0]));

    // The callback of the modify interaction starts a highlight interaction.
    view.interactions.modify({
      Feature,
      modifyend: vi.fn(),
      callback: () =>
        view.interactions.highlight({ callback: highlightFinished }),
    });

    view.interactions.draw({ type: 'Polygon' });

    onTestFinished(() => view.interaction?.finish());

    // The highlight interaction started by the modify callback is finished.
    expect(highlightFinished).toHaveBeenCalledTimes(1);

    expect(view.interaction.interaction).toBeInstanceOf(ol.interaction.Draw);
  });

  it('is bound to the mapview as interactions.finish', async () => {
    const view = await mapview();

    const finish = vi.fn();

    view.interaction = { finish };

    view.interactions.finish();

    expect(finish).toHaveBeenCalledTimes(1);
    expect(view.interaction).toBeUndefined();
  });

  it('warns and returns false if interaction callbacks keep starting interactions', async () => {
    const view = await mapview();

    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});

    // Each finish starts another interaction.
    const finish = vi.fn(() => {
      view.interaction = { finish };
    });

    view.interaction = { finish };

    expect(finishCurrent(view)).toBe(false);

    expect(finish).toHaveBeenCalledTimes(10);
    expect(warn).toHaveBeenCalledTimes(1);

    delete view.interaction;
  });

  it('returns true after finishing the current interaction', async () => {
    const view = await mapview();

    view.interaction = { finish: vi.fn() };

    expect(finishCurrent(view)).toBe(true);
  });

  it('does not replace an interaction which could not be finished', async () => {
    const view = await mapview();

    vi.spyOn(console, 'warn').mockImplementation(() => {});

    // Each finish starts another interaction.
    const finish = vi.fn(() => {
      view.interaction = { finish };
    });

    view.interaction = { finish };

    view.interactions.draw({ type: 'Polygon' });

    // The interaction started by the last finish is still current.
    expect(view.interaction.finish).toBe(finish);

    // The draw interaction was not added to the map.
    expect(
      view.Map.getInteractions()
        .getArray()
        .some((interaction) => interaction instanceof ol.interaction.Draw),
    ).toBe(false);

    delete view.interaction;
  });
});
