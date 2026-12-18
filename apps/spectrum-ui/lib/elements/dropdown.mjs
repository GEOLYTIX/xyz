/**
## /ui/elements/dropdown [Spectrum]

The dropdown elements module exports the dropdown method to create a dropdown element group from a params argument.

The spectrum-ui dropdown keeps the params contract of the MAPP.UI dropdown and renders Spectrum Web Components:

- A single select dropdown is an `<sp-picker>`.
- A multi select dropdown is an `<sp-action-button>` trigger with an `<sp-popover>` holding an `<sp-menu selects="multiple">`.
- A search dropdown is an `<sp-combobox>` which filters the entries while typing.

The pills of a dropdown are rendered as `<sp-tags>`, see {@link module:/ui/elements/pills}.

@requires /ui/elements/pills

@module /ui/elements/dropdown
*/

/**
@function dropdown

@description
The dropdown method returns a dropdown element created from the params argument.

@param {Object} params Parameter for the creation of the dropdown element.
@property {Array} params.entries Array of entry objects. Expected format: [{title: 'Title for Option 1', option: 'option1'}, ...]. `title` is displayed (falls back to `label` or `field`), `option` is the value passed as selected. Add property `selected: true` for an entry selected by default. Entries with an empty string option are removed.
@property {function} [params.callback] Called on selection. Multi select: callback(e, [...selectedOptions], entry). Single select: callback(e, entry). With pills or search the callback is called with the array of selected options.
@property {string} [params.placeholder=''] The placeholder for the list of options.
@property {string} [params.span] Fallback for the placeholder if not provided.
@property {boolean} [params.multi] Allow multiple choice if true.
@property {boolean} [params.multiple] Treated as params.multi in the spectrum dropdown.
@property {boolean} [params.search] Render a combobox which filters the entries.
@property {boolean} [params.pills] Add selected entries as pills to a pills element above the dropdown.
@property {boolean} [params.keepPlaceholder] set this flag to `true` in order to keep the original placeholder after an option is selected.
@property {string} [params.data_id='dropdown'] The data-id attribute for the dropdown control.

The params object is decorated with an update(entries) method to replace the entries of the dropdown in place. See {@link module:/ui/elements/dropdown~update}.

@returns {HTMLElement} The dropdown node with the pills container [optional] and the spectrum control.
*/
export default function dropdown(params) {
  params.selectedTitles = new Set();
  params.selectedOptions = new Set();

  params.placeholder ??= params.span || '';

  params.entries = (params.entries || []).filter(
    (entry) => entry.option !== '',
  );

  params.data_id ??= 'dropdown';

  params.multi ??= params.multiple;

  pillsElement(params);

  // Assign the selected sets from entries flagged as selected.
  selectEntries(params);

  if (params.search) {
    params.control = combobox(params);
  } else if (params.multi) {
    params.control = multiSelect(params);
  } else {
    params.control = picker(params);
  }

  params.node = mapp.utils.html.node`<div class="sp-dropdown">
    ${params.pills?.container}
    ${params.control}`;

  params.update = (entries) => update(params, entries);

  return params.node;
}

/**
@function entryTitle

@description
Returns the title of an entry with the label or field as fallback.

@param {Object} entry The dropdown entry.
@returns {string} The entry title.
*/
function entryTitle(entry) {
  return entry.title || entry.label || entry.field || `${entry.option}`;
}

/**
@function selectEntries

@description
Rebuilds the selected sets from the entries flagged as selected. A pill is added for a selected entry without a pill. The pills addCallback must not call the dropdown callback during the update.

@param {Object} params The dropdown element object.
*/
function selectEntries(params) {
  params.selectedTitles.clear();
  params.selectedOptions.clear();

  params.updating = true;

  try {
    for (const entry of params.entries) {
      if (!entry.selected) continue;

      params.selectedTitles.add(entryTitle(entry));
      params.selectedOptions.add(entry.option);

      if (params.pills && !params.pills.pills.has(entryTitle(entry))) {
        params.pills.add(entryTitle(entry));
      }
    }
  } finally {
    delete params.updating;
  }
}

/**
@function placeholderText

@description
Returns the placeholder text. The joined titles of the selected entries are shown unless the keepPlaceholder or pills flags are set, or no entry is selected.

@param {Object} params The dropdown element object.
@returns {string} The placeholder text.
*/
function placeholderText(params) {
  if (params.keepPlaceholder || params.pills || !params.selectedTitles.size) {
    return params.placeholder;
  }

  return Array.from(params.selectedTitles).join(', ');
}

/**
@function menuItems

@description
Creates an `<sp-menu-item>` for each entry. The item value is the entry index; entry options may not be strings. The item is assigned as entry.li for compatibility with the MAPP.UI dropdown.

@param {Object} params The dropdown element object.
@returns {Array<HTMLElement>} The menu items.
*/
function menuItems(params) {
  return params.entries.map((entry, index) => {
    entry.li = mapp.utils.html.node`<sp-menu-item
      value=${String(index)}
      .selected=${!!entry.selected}>${entryTitle(entry)}`;

    return entry.li;
  });
}

/**
@function picker

@description
Creates the `<sp-picker>` element of a single select dropdown. The picker label is the placeholder; the picker shows the title of the selected entry.

@param {Object} params The dropdown element object.
@returns {HTMLElement} The picker element.
*/
function picker(params) {
  const selectedIndex = params.entries.findIndex((entry) => entry.selected);

  params.picker = mapp.utils.html.node`<sp-picker
    data-id=${params.data_id}
    label=${params.placeholder}
    .value=${selectedIndex >= 0 && !params.keepPlaceholder ? String(selectedIndex) : ''}
    onchange=${(e) => onPickerChange(e, params)}>
    ${menuItems(params)}`;

  return params.picker;
}

/**
@function onPickerChange

@description
The change event handler of the picker. Single select entries can not be unselected. The callback is called with the selected entry.

@param {Event} e The change event from the picker.
@param {Object} params The dropdown element object.
*/
function onPickerChange(e, params) {
  const entry = params.entries[Number(e.target.value)];

  if (!entry) return;

  for (const _entry of params.entries) {
    _entry.selected = _entry === entry;
  }

  params.selectedTitles.clear();
  params.selectedOptions.clear();
  params.selectedTitles.add(entryTitle(entry));
  params.selectedOptions.add(entry.option);

  // The picker shows the placeholder label without a value.
  if (params.keepPlaceholder) {
    e.target.value = '';
  }

  params.callback?.(e, entry);
}

/**
@function multiSelect

@description
Creates the multi select dropdown. An action button triggers a popover with a multiple selection menu. The popover stays open while entries are toggled.

@param {Object} params The dropdown element object.
@returns {HTMLElement} The overlay-trigger element.
*/
function multiSelect(params) {
  params.triggerLabel = mapp.utils.html
    .node`<span class="sp-dropdown-label">${placeholderText(params)}`;

  params.menu = mapp.utils.html.node`<sp-menu
    selects="multiple"
    label=${params.placeholder}
    onchange=${(e) => onMenuChange(e, params)}>
    ${menuItems(params)}`;

  // The offset and the menu width match the popover of an sp-picker.
  return mapp.utils.html.node`<overlay-trigger
    class="sp-dropdown-multi"
    triggered-by="click"
    placement="bottom-start"
    offset="0">
    <sp-action-button
      slot="trigger"
      data-id=${params.data_id}
      onclick=${(e) => {
        params.menu.style.minWidth = `${e.currentTarget.offsetWidth}px`;
      }}>
      ${params.triggerLabel}
      <sp-icon-chevron100 class="sp-dropdown-chevron"></sp-icon-chevron100>
    </sp-action-button>
    <sp-popover slot="click-content" class="sp-dropdown-popover">
      ${params.menu}`;
}

/**
@function onMenuChange

@description
The change event handler of the multiple selection menu. The toggled entry is found by comparing the selected menu values with the selected entry flags. The callback is called with the array of selected options and the toggled entry unless a pills element calls the callback.

@param {Event} e The change event from the menu.
@param {Object} params The dropdown element object.
*/
function onMenuChange(e, params) {
  const values = new Set(e.target.selected);

  const index = params.entries.findIndex(
    (entry, i) => values.has(String(i)) !== !!entry.selected,
  );

  const entry = params.entries[index];

  if (!entry) return;

  entry.selected = !entry.selected;

  if (entry.selected) {
    params.selectedTitles.add(entryTitle(entry));
    params.selectedOptions.add(entry.option);
    params.pills?.add(entryTitle(entry));
  } else {
    params.selectedTitles.delete(entryTitle(entry));
    params.selectedOptions.delete(entry.option);
    params.pills?.remove(entryTitle(entry));
  }

  params.triggerLabel.textContent = placeholderText(params);

  // The pills element will fire the callback.
  if (!params.pills) {
    params.callback?.(e, [...params.selectedOptions], entry);
  }
}

/**
@function combobox

@description
Creates the `<sp-combobox>` of a search dropdown. The combobox filters the entry titles while typing. Committing a title, by selecting a menu item, Enter or blur, toggles the matching entry.

@param {Object} params The dropdown element object.
@returns {HTMLElement} The combobox element.
*/
function combobox(params) {
  const placeholder = params.placeholder || 'Enter search term...';

  params.combobox = mapp.utils.html.node`<sp-combobox
    data-id=${params.data_id}
    autocomplete="list"
    label=${placeholder}
    placeholder=${placeholder}
    .options=${comboboxOptions(params)}
    onchange=${(e) => onComboboxChange(e, params)}>`;

  return params.combobox;
}

/**
@function comboboxOptions

@description
Returns the combobox options for the entries. The option value is the entry title which the combobox assigns as its value on selection.

@param {Object} params The dropdown element object.
@returns {Array<Object>} The combobox options.
*/
function comboboxOptions(params) {
  return params.entries.map((entry) => ({
    itemText: entryTitle(entry),
    value: entryTitle(entry),
  }));
}

/**
@function onComboboxChange

@description
The change event handler of the combobox. The entry with a title matching the combobox value is toggled and the value is cleared. The callback is called with the array of selected options unless a pills element calls the callback.

@param {Event} e The change event from the combobox.
@param {Object} params The dropdown element object.
*/
function onComboboxChange(e, params) {
  const value = e.target.value;

  const entry = params.entries.find((entry) => entryTitle(entry) === value);

  if (!entry) return;

  entry.selected = !entry.selected;

  if (entry.selected) {
    params.selectedTitles.add(entryTitle(entry));
    params.selectedOptions.add(entry.option);
    params.pills?.add(entryTitle(entry));
  } else {
    params.selectedTitles.delete(entryTitle(entry));
    params.selectedOptions.delete(entry.option);
    params.pills?.remove(entryTitle(entry));
  }

  e.target.value = '';

  if (!params.pills) {
    params.callback?.(e, [...params.selectedOptions]);
  }
}

/**
@function update

@description
Replaces the entries of a dropdown in place. The update does not call the callback. Pills of entries which are no longer selected are not removed.

@param {Object} params The dropdown element object.
@param {Array} entries Array of entry objects in the same format as the params.entries of the dropdown method.
*/
function update(params, entries) {
  params.entries = entries.filter((entry) => entry.option !== '');

  selectEntries(params);

  if (params.combobox) {
    params.combobox.options = comboboxOptions(params);
    return;
  }

  const items = menuItems(params);

  if (params.menu) {
    params.menu.replaceChildren(...items);
    params.triggerLabel.textContent = placeholderText(params);
    return;
  }

  params.picker.replaceChildren(...items);

  const selectedIndex = params.entries.findIndex((entry) => entry.selected);

  params.picker.value =
    selectedIndex >= 0 && !params.keepPlaceholder ? String(selectedIndex) : '';
}

/**
@function pillsElement

@description
Assign a pills element to the params.pills property. Removing a pill unselects the matching entry and menu item.

@param {Object} params The dropdown element object.
*/
function pillsElement(params) {
  if (!params.pills) return;

  params.pills = mapp.ui.elements.pills({
    addCallback: () => {
      // The update of the entries must not call the callback with a partial selection.
      if (params.updating) return;

      params.callback?.(null, [...params.selectedOptions]);
    },
    removeCallback: (val) => {
      const entry = params.entries.find((entry) => entryTitle(entry) === val);

      if (entry) {
        entry.selected = false;

        if (entry.li) entry.li.selected = false;

        params.selectedTitles.delete(entryTitle(entry));
        params.selectedOptions.delete(entry.option);

        if (params.menu) {
          params.menu.selected = params.entries
            .map((entry, i) => entry.selected && String(i))
            .filter(Boolean);
        }
      }

      params.callback?.(null, [...params.selectedOptions]);
    },
  });
}
