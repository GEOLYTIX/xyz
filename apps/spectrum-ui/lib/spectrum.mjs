/**
## /ui/spectrum

Registers the Adobe Spectrum Web Components (Generation 1) used by the spectrum-ui prototype.

The components are custom elements. Importing a component module defines its tag, eg. `<sp-picker>`. The elements are styled only inside an `<sp-theme>` element; the spectrum view template wraps the application in `<sp-theme system="spectrum-two">`.

The spectrum-two system with the light and dark colour and the medium scale are registered. Other systems and scales are not bundled.

@module /ui/spectrum
*/

import '@spectrum-web-components/theme/sp-theme.js';
import '@spectrum-web-components/theme/spectrum-two/theme-light.js';
import '@spectrum-web-components/theme/spectrum-two/theme-dark.js';
import '@spectrum-web-components/theme/spectrum-two/scale-medium.js';

import '@spectrum-web-components/action-button/sp-action-button.js';
import '@spectrum-web-components/button/sp-button.js';
import '@spectrum-web-components/checkbox/sp-checkbox.js';
import '@spectrum-web-components/combobox/sp-combobox.js';
import '@spectrum-web-components/field-label/sp-field-label.js';
import '@spectrum-web-components/icons-ui/icons/sp-icon-chevron100.js';
import '@spectrum-web-components/icons-ui/icons/sp-icon-cross75.js';
import '@spectrum-web-components/menu/sp-menu.js';
import '@spectrum-web-components/menu/sp-menu-item.js';
import '@spectrum-web-components/overlay/overlay-trigger.js';
import '@spectrum-web-components/picker/sp-picker.js';
import '@spectrum-web-components/popover/sp-popover.js';
import '@spectrum-web-components/search/sp-search.js';
import '@spectrum-web-components/slider/sp-slider.js';
import '@spectrum-web-components/slider/sp-slider-handle.js';
import '@spectrum-web-components/switch/sp-switch.js';
import '@spectrum-web-components/tabs/sp-tab.js';
import '@spectrum-web-components/tabs/sp-tabs.js';
import '@spectrum-web-components/tags/sp-tag.js';
import '@spectrum-web-components/tags/sp-tags.js';
import '@spectrum-web-components/toast/sp-toast.js';

/**
@function themeRoot

@description
Returns the `<sp-theme>` element of the document. Elements which are appended to the document body, eg. toasts, must be appended to the theme element instead to be styled by Spectrum.

@returns {HTMLElement} The sp-theme element or the document body as fallback.
*/
export function themeRoot() {
  return document.querySelector('sp-theme') || document.body;
}
