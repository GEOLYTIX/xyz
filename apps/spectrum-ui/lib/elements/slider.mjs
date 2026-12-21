/**
Exports method to create a slider element group.

The spectrum-ui slider renders the range as an `<sp-slider>` element. The numericInput element keeps the formatting and numeric checks of the MAPP.UI slider.

@module /ui/elements/slider
*/

/**
@function slider

@description
The slider method creates a numeric input element nested in a group with an associated range slider element.

The params.value property must be between params.min and params.max params.

@param {Object} params Parameter for slider element.
@property {numeric} params.value Parameter value.
@property {numeric} [params.val] Value to assign if params.value is undefined.
@property {numeric} [params.newValue] Pending value, eg. from an entry.default. The range position shows the newValue if defined.
@property {numeric} params.min Numeric range min.
@property {numeric} params.max Numeric range max.

@returns {HTMLElement} Element group containing range and numeric input elements.
*/
export default function slider(params) {
  params.group_id ??= params.data_id || 'slider';

  params.data_id = 'a';

  // Name of range input to update on input.
  params.rangeInput = 'rangeInput';

  // Range inputs require a step.
  params.step ??= 1;

  // Set value to val if value is not defined. A null value must not be replaced.
  if (params.value === undefined) params.value = params.val;

  // The range position must show a pending newValue, eg. from an entry.default.
  const position =
    params.newValue === undefined ? params.value : params.newValue;

  params.title ??= '';

  params.style ??= '';

  // Create numericInput element for formatting and numeric checks.
  const numericInput = mapp.ui.elements.numericInput(params);

  // The sliderElement property is required to update the range input on numeric input.
  params.sliderElement = mapp.utils.html.node`
    <div
      role="group"
      data-id=${params.group_id}
      title=${params.title}
      class="sp-input-range single"
      style=${params.style}>
      <div class="label-row">
        <label>${params.label}
        ${numericInput}
        </label>
      </div>
      <sp-slider data-id="a"
        name="rangeInput"
        label=${params.label || params.title || params.group_id}
        label-visibility="none"
        min=${params.min}
        max=${params.max}
        step=${params.step}
        .value=${Number(position)}
        oninput=${(e) => onRangeInput(e, params)}
        onchange=${(e) => onRangeInput(e, params)}>
      </sp-slider>`;

  return params.sliderElement;

  /**
  @function onRangeInput

  @description
  Assign value from range type input to associated numericInput element.

  Formatting and numeric checks will be handled by the numericInput element.

  @param {Object} e oninput event from range type input.
  @param {Object} params params object used to pass additional params to the numericInput input function.
  */
  function onRangeInput(e, params) {
    const val = Number(e.target.value);

    // The sp-slider dispatches input and change events for the same value.
    if (Number(params.newValue ?? params.value) === val) return;

    //Needed to indicate that the change is coming from a slider element
    params.onRangeInput = true;

    numericInput.value = val;

    // Trigger formatting and numeric checks.
    numericInput.dispatchEvent(new Event('change'));
  }
}
