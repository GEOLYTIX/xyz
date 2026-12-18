/**
Exports method to create a slider_ab element group.

The spectrum-ui slider_ab renders the range as an `<sp-slider>` with two `<sp-slider-handle>` elements. The a handle can not pass the b handle.

@module /ui/elements/slider_ab
*/

/**
@function slider_ab

@description
The slider method creates a range slider element with two numeric input elements [a/b].

The params.value property must be between params.min and params.max params.

@param {Object} params Parameter for slider element.
@property {numeric} params.val_a Parameter value for a input.
@property {numeric} params.val_b Parameter value for b input.
@property {numeric} params.min Numeric range min.
@property {numeric} params.max Numeric range max.

@returns {HTMLElement} Element group containing range and numeric input elements.
*/
export default function slider_ab(params) {
  params.group_id ??= params.data_id || 'slider_ab';

  params.step ??= 1;

  const minInputParams = {
    ...params,
    callback: params.callback_a,
    data_id: 'a',
    dynamicWidth: true,
    numericChecks,
    rangeInput: 'minRangeInput',
    value: params.val_a,
  };

  // Create numericInput element for formatting and numeric checks.
  const minNumericInput = mapp.ui.elements.numericInput(minInputParams);

  const maxInputParams = {
    ...params,
    callback: params.callback_b,
    data_id: 'b',
    dynamicWidth: true,
    numericChecks,
    rangeInput: 'maxRangeInput',
    value: params.val_b,
  };

  // Create numericInput element for formatting and numeric checks.
  const maxNumericInput = mapp.ui.elements.numericInput(maxInputParams);

  /**
  @function numericChecks

  @description
  The numericChecks method checks whether a provided numeric value is a number, larger than params.min, and smaller than params.max.

  The slider_ab numericCheck methods returns false if the 'a' slider element value exceeds the 'b' slider element value or vice versa.

  @param {Object} value The numeric value to check.
  @param {Object} params The config object argument.
  @property {numeric} params.min Value must be larger than min.
  @property {numeric} params.max Value must be smaller than max.
  @property {boolean} params.showMinMax Whether the minmax-row element should be displayed.
  @property {string} params.data_id The id of the numeric input element.

  @returns {Boolean} true if checks are passed.
  */
  function numericChecks(value, params) {
    // Check whether value is a null.
    if (value === null) return false;
    // Check whether value is a number.
    if (Number.isNaN(Number(value))) return false;

    //Value should be cast to number
    value = Number(value);

    if (
      params.data_id === 'a' &&
      value > Number(maxInputParams.newValue ?? maxInputParams.value)
    ) {
      return false;
    }

    if (
      params.data_id === 'b' &&
      value < Number(minInputParams.newValue ?? minInputParams.value)
    ) {
      return false;
    }

    // Check if the value is within the allowed range
    return !(value < params.min || value > params.max);
  }

  // The min max row should only be displayed with the showMinMax property flag.
  const minmaxClasslist = params.showMinMax
    ? 'minmax-row'
    : 'minmax-row display-none';

  const minLabel = mapp.utils.formatNumericValue({
    value: params.min,
    ...params,
  });
  const maxLabel = mapp.utils.formatNumericValue({
    value: params.max,
    ...params,
  });

  const element = mapp.utils.html.node`
    <div
      role="group"
      data-id=${params.group_id}
      class="sp-input-range multi">
      <div class="label-row">
        ${minNumericInput} ${maxNumericInput}
      </div>
      <sp-slider
        label=${params.label || params.group_id}
        label-visibility="none"
        min=${params.min}
        max=${params.max}
        step=${params.step}
        oninput=${onRangeInput}
        onchange=${onRangeInput}>
        <sp-slider-handle
          slot="handle"
          data-id="a"
          name="minRangeInput"
          label="min"
          max="next"
          .value=${Number(params.val_a)}>
        </sp-slider-handle>
        <sp-slider-handle
          slot="handle"
          data-id="b"
          name="maxRangeInput"
          label="max"
          min="previous"
          .value=${Number(params.val_b)}>
        </sp-slider-handle>
      </sp-slider>
      <div class=${minmaxClasslist}>
        <span>${minLabel}</span><span>${maxLabel}</span>
      </div>`;

  // The sliderElement property is required to update the range input on numeric input.
  minInputParams.sliderElement = element;
  maxInputParams.sliderElement = element;

  /**
  @function onRangeInput

  @description
  Assign value from range type input to associated numericInput element.

  Formatting and numeric checks will be handled by the numericInput element.

  @param {Object} e oninput event from range type input.
  */
  function onRangeInput(e) {
    // The input and change events bubble from the sp-slider-handle.
    const handle = e.target.closest?.('sp-slider-handle');

    if (!handle) return;

    const val = Number(handle.value);

    const [inputParams, numericInput] =
      handle.dataset.id === 'a'
        ? [minInputParams, minNumericInput]
        : [maxInputParams, maxNumericInput];

    // The sp-slider dispatches input and change events for the same value.
    if (Number(inputParams.newValue ?? inputParams.value) === val) return;

    //Needed to indicate that the change is coming from a slider element
    inputParams.onRangeInput = true;
    numericInput.value = val;

    // Trigger formatting and numeric checks.
    numericInput.dispatchEvent(new Event('change'));
  }

  const range = params.max - params.min;

  if (!range) {
    return mapp.utils.html.node`<div>No available range for slider element.`;
  }

  return element;
}
