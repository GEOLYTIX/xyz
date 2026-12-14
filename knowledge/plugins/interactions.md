---
type: Guide
title: Map interactions and locations
description: How a plugin starts and finishes its own map interaction, waits for the confirm to discard a location edit, and locks a location view while it works; use when a plugin handles map clicks or changes a location.
resource: ../../apps/mapp/lib/mapview/interactions/finish.mjs
tags: [plugins, mapp, ui, interactions, location, guide]
status: draft
sources:
  - id: finish
    resource: ../../apps/mapp/lib/mapview/interactions/finish.mjs
  - id: mapview
    resource: ../../apps/mapp/lib/mapview/_mapview.mjs
  - id: decorate
    resource: ../../apps/mapp/lib/location/decorate.mjs
  - resource: ../../apps/mapp/tests/mapview/interactions/finish.test.mjs
  - resource: ../../apps/mapp/tests/location/decorate.test.mjs
---
# Map interactions and locations

A [plugin](authoring.md) which handles map clicks, eg. a measurement or a
streetview, starts its own map interaction. A plugin which changes a
location, eg. an isoline saved to the location, locks the location view
while it works.

## Starting an interaction

The mapview has one current interaction, `mapview.interaction`. A plugin
calls `mapview.interactions.finish(retry)` before it assigns its own, not
`mapview.interaction.finish()`.[^mapview] It finishes the current
interaction, and any interaction which the finished interaction's callback
started.[^finish]

`finish()` returns `false` while an interaction is still current:

- while the user confirms to discard a changed location geometry, eg. a
  modify started from a geometry entry. `retry` is called once the user
  confirms; cancelling the dialog keeps the edit.
- after a cycle of callbacks which keep starting interactions.

On `false` the plugin neither assigns its interaction nor sets its button
`active`. Without a `retry`, the user has to click the button again.

```js
function start() {
  if (!mapview.interactions.finish(start)) return;

  button.classList.add('active');

  const interaction = {
    type: 'measure',
    finish() {
      if (interaction.finished) return;
      interaction.finished = true;
      mapview.Map.un('click', onClick);
      button.classList.remove('active');
      if (mapview.interaction === interaction) delete mapview.interaction;
    },
  };

  mapview.interaction = interaction;
  mapview.Map.on('click', onClick);
}
```

The plugin's `finish` removes only its own listeners and layers, and
deletes `mapview.interaction` only while it is still current: its callback
may run after another interaction has started.

## Locations

Saving or closing a location doesn't finish a plugin interaction, eg. a
route measurement started while an isoline was requested.[^decorate] See
[location geometry editing](../workspace/location/geometry-editing.md#map-interactions).

A plugin locks a location view while it works with `location.lock(id)`, and
calls the returned `release` function in a `finally` block.[^decorate] The
view stays locked until every holder has released its lock; see
[location editing](../workspace/location/editing.md#while-saving).

```js
const release = location.lock('isoline');
try {
  await requestIsoline(location);
  await location.update();
} finally {
  release();
}
```

## Pitfalls

- The `disabled` class of `location.view` isn't a lock: a render removes
  it, and it doesn't block the keyboard.
- A finish which acts on `mapview.interaction` rather than its own
  interaction removes the listeners of whichever interaction is current.

[^mapview]: mapview/_mapview.mjs interactions.finish
[^finish]: mapview/interactions/finish.mjs finishCurrent and confirmFinish
[^decorate]: location/decorate.mjs lock, update and remove
