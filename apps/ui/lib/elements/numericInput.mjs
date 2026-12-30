/**
### mapp.ui.elements.numericInput()

Exports the numericInput elements method.

@module /ui/elements/numericInput
*/

/**
@function numericInput

@description
Creates a type=text input element with validation checks oninput.

@param {Object} params Parameter for the creation of the input element.
@property {string} [params.placeholder=''] The placeholder for the text input.
@property {string} [params.data_id='numeric-input'] The data id attribute for the input element.

@returns {Object} HTML input element
*/
export default function numericInput(params) {
  params.placeholder ??= '';
  params.data_id ??= 'numeric-input';
  params.numericChecks ??= numericChecks;

  const value = mapp.utils.formatNumericValue(params);
  const width = params.dynamicWidth ? value.length + 1.3 + 'ch' : '100%';
  const style = `text-align: center; width: ${width}`;

  const numericInput = mapp.utils.html.node`<input
    data-id=${params.data_id}
    type="text"
    style=${style}
    placeholder=${params.placeholder}
    value=${value}
    onchange=${(e) => oninput(e, params)}
    onfocus=${(e) => onfocus(e, params)}
    oninput=${(e) => oninput(e, params)}>`;

  return numericInput;
}

/**
@function onfocus

@description
Removes the prefix, suffix and thousand separators from the input value on focus. An empty value clears the input.

The value keeps the locale decimal separator, eg. 1,5 in de-DE, so an edit of the focused value is unformatted with the same locale. A 1.5 in de-DE would be unformatted as 15.

@param {Object} e The focus event from the input element.
@param {Object} params The config object argument.
@property {Object} [params.formatterParams] The locale for the decimal separator.
*/
function onfocus(e, params) {
  const value = mapp.utils.unformatStringValue({
    ...params,
    stringValue: e.target.value,
  });

  // An empty value must not leave the prefix and suffix in the editable text, eg. £ m.
  if (value === null) {
    e.target.value = '';
    return;
  }

  // An invalid input is not changed.
  if (Number.isNaN(value)) return;

  let editValue = String(value);

  const locale = params.formatterParams?.locale;

  if (locale) {
    const decimalSeparator = new Intl.NumberFormat(locale)
      .formatToParts(1.1)
      .find((part) => part.type === 'decimal')?.value;

    if (decimalSeparator) {
      editValue = editValue.replace('.', decimalSeparator);
    }
  }

  e.target.value = editValue;
}

/**
@function oninput

@description
Creates a type=text input element with validation checks for numeric values.

The value of an associated sliderElement will be updated if validated.

@param {Object} e The event object from input element.
@param {Object} params The config object argument.
@property {Object} e.target The input element.
@property {Object} params.callback A callback method is required.
*/
function oninput(e, params) {
  // Assign stringValue from input target.
  params.stringValue = e.target.value;

  // The locale format must be removed before the numeric checks, eg. 1,5 is 1.5 in de-DE. The range input value has no format.
  const value = params.onRangeInput
    ? params.stringValue
    : mapp.utils.unformatStringValue(params);

  // The range input value has no trailing decimal separator to preserve.
  if (params.onRangeInput) delete params.lastCharacter;

  if (params.numericChecks(value, params)) {
    // Assign numeric newValue.
    params.newValue = value;
    // The numericCheck passes.
    delete params.invalid;
    e.target.classList.remove('invalid');

    // Updated sliderElement value only if validated.
    // A cleared input is not synchronised, the range thumb stays at the last numeric value.
    if (params.sliderElement && params.newValue !== null) {
      // Set styling param for the track.
      params.sliderElement.style.setProperty(
        `--${e.target.dataset.id}`,
        params.newValue,
      );

      // Set value for the range input.
      params.sliderElement.querySelector(`[name=${params.rangeInput}]`).value =
        params.newValue;
    }
  } else {
    // The numericCheck fails.
    params.invalid = true;
    // The trailing decimal separator of a rejected value must not be appended to a later value.
    delete params.lastCharacter;
    e.target.classList.add('invalid');
  }

  // The invalid input should not be formatted.
  if (params.invalid) return params.callback();

  // Pass valid newValue to callback method.
  params.callback(params.newValue);

  // Re-format the value once editing is committed, ie. on blur (native 'change')
  // or when the range slider dispatches a synthetic 'change' event. The value
  // must not be re-formatted on every 'input' keystroke or prefix/suffix chars
  // would corrupt the value while the user is still typing.
  if (e.type === 'change') {
    e.target.value = mapp.utils.formatNumericValue(params);
  }

  if (params.dynamicWidth) {
    e.target.style.width = e.target.value.length + 1.3 + 'ch';
  }
  //Mark the onRangeInput to false is the origin of the input call could come from either a slider or input
  params.onRangeInput = false;
}

/**
@function numericChecks

@description
The numericChecks method checks whether a provided numeric value is a number, not smaller than params.min, and not larger than params.max.

The value is the unformatted input value, or the value string of a range input. An empty input is null and passes the checks, unless the input is from a range input.

A min or max of 0 is a limit.

@param {number|string|null} value The numeric value to check.
@param {Object} params The config object argument.
@property {numeric} [params.min] Value must not be smaller than min.
@property {numeric} [params.max] Value must not be larger than max.
@property {boolean} [params.onRangeInput] The value is from a range input.

@returns {Boolean} true if checks are passed.
*/
function numericChecks(value, params) {
  // An empty input clears the value. A range input always has a value.
  if (value === null) return !params.onRangeInput;

  value = Number(value);

  // Check whether value is a number.
  if (Number.isNaN(value)) return false;

  if (params.min !== undefined && params.min !== null && value < params.min) {
    // The value is smaller than min.
    return false;
  }

  if (params.max !== undefined && params.max !== null && value > params.max) {
    // The value is larger than max.
    return false;
  }

  return true;
}
