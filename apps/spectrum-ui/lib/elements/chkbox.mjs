/**
## /ui/elements/chkbox

Exports the default chkbox element method as mapp.ui.elements.chkbox()

The spectrum-ui chkbox is an `<sp-checkbox>` element.

@module /ui/elements/chkbox
*/

/**
@function chkbox

@description
The chkbox element method will create an `<sp-checkbox>` element. The checked state is the checked property of the returned element.

The onchange method provided as params property will be executed if the checkbox input element is toggled.

@param {Object} params Parameter for the chkbox input element and label.
@property {string} params.label The string for the chkbox label span.
@property {string} [params.data_id] The string value assigned as data-id label element property.
@property {string} [params.name] Optional custom string value assigned as name attribute to inner input.
@property {function} [params.onchange] The method called by the input element onchange event.
@property {boolean} [params.disabled] The input element is disabled.
@property {boolean} [params.checked] The checkbox input element is checked.
@returns {HTMLElement} The sp-checkbox element.
*/
export default function chkbox(params) {
  params.data_id ??= 'chkbox';
  params.name ??= 'mapp-ui-chkbox-element';

  const chkbox = mapp.utils.html.node`<sp-checkbox
    data-id=${params.data_id}
    class="checkbox"
    name=${params.name}
    .disabled=${!!params.disabled}
    .checked=${!!params.checked}
    onchange=${(e) => {
      params.onchange?.(e.target.checked, params.val);
    }}>${params.label}`;

  return chkbox;
}
