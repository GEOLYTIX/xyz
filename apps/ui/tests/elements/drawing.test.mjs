import { describe, expect, it, vi } from 'vitest';

const { drawOnclick } = mapp.ui.elements.drawing;

/**
Creates a stub layer or geometry entry [layer.location] with a stub mapview which records the draw interactions. The finish method returns the finished param, false if the user must confirm to cancel the current interaction.
*/
function stubLayer({ finished = true, location } = {}) {
  const mapview = {
    interactions: {
      draw: vi.fn((params) => {
        mapview.interaction = { finish: vi.fn(), ...params };
      }),
      finish: vi.fn(() => finished),
      highlight: vi.fn(),
    },
  };

  const layer = {
    display: true,
    draw: { hideHelp: true },
    location,
    mapview,
  };

  const interaction = { btn: document.createElement('button') };

  return { interaction, layer, mapview };
}

function stubLocation() {
  return { confirmUpdate: vi.fn(async () => undefined) };
}

describe('ui/elements/drawing drawOnclick', () => {
  it('assigns the draw interaction of a geometry entry to the entry location', async () => {
    const location = stubLocation();

    const { interaction, layer, mapview } = stubLayer({ location });

    await drawOnclick({}, layer, interaction);

    expect(mapview.interaction.location).toBe(location);
    expect(interaction.btn.classList).toContain('active');
  });

  it('does not assign a location to the draw interaction of a layer', async () => {
    const { interaction, layer, mapview } = stubLayer();

    await drawOnclick({}, layer, interaction);

    expect(mapview.interactions.draw).toHaveBeenCalledTimes(1);
    expect(mapview.interaction.location).toBeUndefined();
  });

  it('starts the draw interaction once the cancel of the current interaction is confirmed', async () => {
    const { interaction, layer, mapview } = stubLayer({ finished: false });

    await drawOnclick({}, layer, interaction);

    // The draw is not started while the confirm dialog is shown.
    expect(mapview.interactions.draw).not.toHaveBeenCalled();
    expect(interaction.btn.classList).not.toContain('active');

    // The finishCurrent method calls the retry once the dialog is confirmed.
    mapview.interactions.finish.mockReturnValue(true);
    await mapview.interactions.finish.mock.calls[0][0]();

    expect(mapview.interactions.draw).toHaveBeenCalledTimes(1);
    expect(interaction.btn.classList).toContain('active');
  });

  it('cancels its own draw interaction without a confirm when the button is toggled off', async () => {
    const { interaction, layer, mapview } = stubLayer({
      location: stubLocation(),
    });

    await drawOnclick({}, layer, interaction);

    const current = mapview.interaction;

    // A draw with changes.
    current.changed = true;

    await drawOnclick({}, layer, interaction);

    // The finish method is only called to start the draw interaction.
    expect(mapview.interactions.finish).toHaveBeenCalledTimes(1);
    expect(current.finish).toHaveBeenCalledTimes(1);
    expect(mapview.interactions.highlight).toHaveBeenCalledTimes(1);
    expect(interaction.btn.classList).not.toContain('active');
  });

  it('keeps an interaction of another source when the button is toggled off', async () => {
    const { interaction, layer, mapview } = stubLayer();

    await drawOnclick({}, layer, interaction);

    // Another interaction became current, eg. from a plugin.
    const other = { finish: vi.fn() };
    mapview.interaction = other;

    await drawOnclick({}, layer, interaction);

    expect(other.finish).not.toHaveBeenCalled();
    expect(mapview.interaction).toBe(other);
    expect(interaction.btn.classList).not.toContain('active');
  });
});
