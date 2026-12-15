import { describe, expect, it, onTestFinished, vi } from 'vitest';
import finishCurrent from '../../../lib/mapview/interactions/finish.mjs';
import { createMapview, getLocale, pointerClick } from '../../helpers.mjs';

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

/**
Returns a location interaction with changes, eg. a modified location geometry.
*/
function locationEdit() {
  return {
    changed: true,
    finish: vi.fn(),
    location: {},
  };
}

describe('mapview interactions finish location interactions', () => {
  it('finishes a location interaction without changes', async () => {
    const view = await mapview();

    const confirm = vi.spyOn(mapp.utils, 'confirm');

    const interaction = { ...locationEdit(), changed: false };

    view.interaction = interaction;

    expect(finishCurrent(view)).toBe(true);

    expect(confirm).not.toHaveBeenCalled();
    expect(interaction.finish).toHaveBeenCalledTimes(1);
  });

  it('finishes an interaction with changes which does not belong to a location', async () => {
    const view = await mapview();

    const confirm = vi.spyOn(mapp.utils, 'confirm');

    const interaction = { ...locationEdit(), location: undefined };

    view.interaction = interaction;

    expect(finishCurrent(view)).toBe(true);

    expect(confirm).not.toHaveBeenCalled();
    expect(interaction.finish).toHaveBeenCalledTimes(1);
  });

  it('asks to confirm the cancel of a location interaction with changes', async () => {
    const view = await mapview();

    const confirm = vi.spyOn(mapp.utils, 'confirm').mockResolvedValue(true);

    const interaction = locationEdit();
    const retry = vi.fn();

    view.interaction = interaction;

    // The interaction is current while the dialog is shown.
    expect(finishCurrent(view, retry)).toBe(false);
    expect(view.interaction).toBe(interaction);
    expect(interaction.finish).not.toHaveBeenCalled();

    expect(confirm).toHaveBeenCalledWith({
      text: mapp.dictionary.location_edit_discard,
    });

    await vi.waitFor(() => expect(retry).toHaveBeenCalledTimes(1));

    expect(interaction.finish).toHaveBeenCalledTimes(1);
    expect(view.interaction).toBeUndefined();
  });

  it('keeps a location interaction with changes if the cancel is not confirmed', async () => {
    const view = await mapview();

    let resolve;
    vi.spyOn(mapp.utils, 'confirm').mockImplementation(
      () => new Promise((r) => (resolve = r)),
    );

    const interaction = locationEdit();
    const retry = vi.fn();

    view.interaction = interaction;

    expect(finishCurrent(view, retry)).toBe(false);

    resolve(false);
    await Promise.resolve();
    await Promise.resolve();

    expect(retry).not.toHaveBeenCalled();
    expect(interaction.finish).not.toHaveBeenCalled();
    expect(view.interaction).toBe(interaction);

    delete view.interaction;
  });

  it('shows only one confirm dialog for a location interaction', async () => {
    const view = await mapview();

    let resolve;
    const confirm = vi
      .spyOn(mapp.utils, 'confirm')
      .mockImplementation(() => new Promise((r) => (resolve = r)));

    const interaction = locationEdit();
    const first = vi.fn();
    const second = vi.fn();

    view.interaction = interaction;

    expect(finishCurrent(view, first)).toBe(false);
    expect(finishCurrent(view, second)).toBe(false);

    expect(confirm).toHaveBeenCalledTimes(1);

    resolve(true);

    await vi.waitFor(() => expect(first).toHaveBeenCalledTimes(1));

    expect(second).not.toHaveBeenCalled();
  });

  it('calls the retry if the location interaction was finished while the dialog was shown', async () => {
    const view = await mapview();

    let resolve;
    vi.spyOn(mapp.utils, 'confirm').mockImplementation(
      () => new Promise((r) => (resolve = r)),
    );

    const interaction = locationEdit();
    const retry = vi.fn();

    view.interaction = interaction;

    expect(finishCurrent(view, retry)).toBe(false);

    // The escape key finishes the interaction while the dialog is shown.
    delete view.interaction;

    resolve(true);

    await vi.waitFor(() => expect(retry).toHaveBeenCalledTimes(1));

    expect(interaction.finish).not.toHaveBeenCalled();
  });

  it('restores the highlight interaction after a confirm without a retry', async () => {
    const view = await mapview();

    vi.spyOn(mapp.utils, 'confirm').mockResolvedValue(true);

    const interaction = locationEdit();

    view.interaction = interaction;

    // A plugin finishes the current interaction before it assigns its own interaction.
    expect(view.interactions.finish()).toBe(false);

    await vi.waitFor(() => expect(view.interaction?.type).toBe('highlight'));

    expect(interaction.finish).toHaveBeenCalledTimes(1);

    view.interaction.finish();
  });

  it('starts a draw interaction once the cancel of a location interaction is confirmed', async () => {
    const view = await mapview();

    vi.spyOn(mapp.utils, 'confirm').mockResolvedValue(true);

    const interaction = locationEdit();

    view.interaction = interaction;

    view.interactions.draw({ type: 'Polygon' });

    // The draw interaction is not started while the dialog is shown.
    expect(view.interaction).toBe(interaction);

    await vi.waitFor(() =>
      expect(view.interaction?.interaction).toBeInstanceOf(ol.interaction.Draw),
    );

    onTestFinished(() => view.interaction?.finish());

    expect(interaction.finish).toHaveBeenCalledTimes(1);

    // The drawend of the draw started by the retry shows the context menu.
    for (const pixel of [
      [100, 100],
      [300, 100],
      [300, 300],
      [100, 100],
    ]) {
      pointerClick(view, pixel);
    }

    await vi.waitFor(() => expect(view.popup()).toBeTruthy());

    expect(
      [...view.popup().querySelectorAll('ul > li')].map((li) =>
        li.textContent.trim(),
      ),
    ).toEqual([mapp.dictionary.save, mapp.dictionary.cancel]);
  });

  it('marks a modify interaction as changed once the feature has been modified', async () => {
    const view = await mapview();

    const Feature = new ol.Feature(new ol.geom.Point([0, 0]));

    view.interactions.modify({ Feature, modifyend: vi.fn() });

    onTestFinished(() => view.interaction?.finish());

    expect(view.interaction.changed).toBeUndefined();

    view.interaction.interaction.dispatchEvent({
      type: 'modifyend',
      features: new ol.Collection([Feature]),
    });

    expect(view.interaction.changed).toBe(true);
  });

  it('marks a draw interaction as changed once a vertex has been drawn', async () => {
    const view = await mapview();

    view.interactions.draw({ type: 'Polygon' });

    onTestFinished(() => view.interaction?.finish());

    expect(view.interaction.changed).toBeUndefined();

    view.interaction.interaction.dispatchEvent({
      type: 'drawstart',
      feature: new ol.Feature(new ol.geom.Polygon([[[0, 0]]])),
    });

    expect(view.interaction.changed).toBe(true);
  });
});
