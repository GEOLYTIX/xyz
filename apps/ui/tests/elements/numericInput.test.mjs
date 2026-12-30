import { describe, expect, it, vi } from 'vitest';

const { numericInput, slider } = mapp.ui.elements;

/**
Params with an en-GB number format, so the formatted values don't depend on the browser locale.
*/
function params(config = {}) {
  return {
    formatterParams: { locale: 'en-GB' },
    callback: vi.fn(),
    ...config,
  };
}

/**
Sets the value of the input and dispatches an input or change event.
*/
function type(input, value, event = 'input') {
  input.value = value;
  input.dispatchEvent(new Event(event));
}

describe('ui/elements/numericInput', () => {
  it('creates a text input with the formatted value', () => {
    const node = numericInput(params({ value: 12345.6 }));

    expect(node.type).toBe('text');
    expect(node.dataset.id).toBe('numeric-input');
    expect(node.value).toBe('12,345.6');
    expect(node.style.width).toBe('100%');
  });

  it('formats the value with prefix and suffix', () => {
    const node = numericInput(params({ value: 5, prefix: '£', suffix: 'k' }));

    expect(node.value).toBe('£5k');
  });

  it('passes a valid value to the callback', () => {
    const config = params({ value: 1 });

    const node = numericInput(config);

    type(node, '1500');

    expect(config.callback).toHaveBeenCalledWith(1500);
    expect(config.newValue).toBe(1500);
    expect(config.invalid).toBeUndefined();
    expect(node.classList).not.toContain('invalid');
  });

  it('formats the value on change', () => {
    const node = numericInput(params({ value: 1 }));

    type(node, '1500', 'change');

    expect(node.value).toBe('1,500');
  });

  it('removes the format on focus', () => {
    const node = numericInput(params({ value: 1500 }));

    node.dispatchEvent(new Event('focus'));

    expect(node.value).toBe('1500');
  });

  it.each([
    ['not a number', 'abc', {}],
    ['smaller than min', '5', { min: 10 }],
    ['larger than max', '50', { max: 10 }],
  ])('marks a value which is %s as invalid', (_, value, limits) => {
    const config = params({ value: 1, ...limits });

    const node = numericInput(config);

    type(node, value);

    expect(config.invalid).toBe(true);
    expect(node.classList).toContain('invalid');

    // The callback is called without a value.
    expect(config.callback).toHaveBeenCalledWith();
  });

  // https://github.com/GEOLYTIX/xyz/issues/3033
  it.each([
    ['smaller than a min of 0', '-5', { min: 0 }],
    ['larger than a max of 0', '5', { max: 0 }],
  ])('marks a value which is %s as invalid', (_, value, limits) => {
    const config = params({ value: -1, ...limits });

    const node = numericInput(config);

    type(node, value);

    expect(config.invalid).toBe(true);
  });

  it.each([
    ['the min', '0', { min: 0, max: 10 }, 0],
    ['the max', '0', { min: -10, max: 0 }, 0],
  ])('accepts a value equal to %s', (_, value, limits, expected) => {
    const config = params({ value: -1, ...limits });

    const node = numericInput(config);

    type(node, value);

    expect(config.invalid).toBeUndefined();
    expect(config.callback).toHaveBeenCalledWith(expected);
  });

  // https://github.com/GEOLYTIX/xyz/issues/3034
  it('accepts a decimal with the decimal separator of the locale', () => {
    const config = params({
      value: 1,
      formatterParams: { locale: 'de-DE' },
    });

    const node = numericInput(config);

    type(node, '1,5');

    expect(config.invalid).toBeUndefined();
    expect(config.callback).toHaveBeenCalledWith(1.5);
  });

  it('accepts a value with the thousand separator of the locale', () => {
    const config = params({ value: 1, max: 2000 });

    const node = numericInput(config);

    type(node, '1,500');

    expect(config.invalid).toBeUndefined();
    expect(config.callback).toHaveBeenCalledWith(1500);
  });

  it('checks the unformatted value against the limits', () => {
    const config = params({
      value: 1,
      max: 10,
      formatterParams: { locale: 'de-DE' },
    });

    const node = numericInput(config);

    // 10,5 is 10.5 in de-DE and larger than the max.
    type(node, '10,5');

    expect(config.invalid).toBe(true);
  });

  it('passes null to the callback for an empty input', () => {
    const config = params({ value: 5, min: 1 });

    const node = numericInput(config);

    type(node, '');

    expect(config.invalid).toBeUndefined();
    expect(config.callback).toHaveBeenCalledWith(null);
  });

  it('round trips a locale formatted value with prefix and suffix', () => {
    const config = params({
      value: 1234.5,
      prefix: '€',
      suffix: ' m',
      formatterParams: { locale: 'de-DE' },
    });

    const node = numericInput(config);

    expect(node.value).toBe('€1.234,5 m');

    node.dispatchEvent(new Event('focus'));

    // The focused value keeps the de-DE decimal separator.
    expect(node.value).toBe('1234,5');

    type(node, '2.345,6 m', 'change');

    expect(config.callback).toHaveBeenCalledWith(2345.6);
    expect(node.value).toBe('€2.345,6 m');
  });

  it('unformats an edit of the focused value with the locale', () => {
    const config = params({
      value: 1.5,
      max: 10,
      formatterParams: { locale: 'de-DE' },
    });

    const node = numericInput(config);

    node.dispatchEvent(new Event('focus'));

    expect(node.value).toBe('1,5');

    // Append a digit to the text left by focus.
    type(node, `${node.value}6`);

    expect(config.invalid).toBeUndefined();
    expect(config.callback).toHaveBeenCalledWith(1.56);
  });

  it('rejects a value with more than one decimal separator', () => {
    const config = params({ value: 1 });

    const node = numericInput(config);

    type(node, '1.2.3', 'change');

    expect(config.invalid).toBe(true);
    expect(config.callback).not.toHaveBeenCalledWith(1.2);
  });

  it('does not restore a trailing 0 fraction after clearing the input', () => {
    const config = params({ value: 5 });

    const node = numericInput(config);

    type(node, '5.0');
    type(node, '', 'change');

    expect(config.callback).toHaveBeenLastCalledWith(null);
    expect(node.value).toBe('');
  });

  it('accepts the digits of a value with non-numeric characters', () => {
    const config = params({ value: 1 });

    const node = numericInput(config);

    // There is no suffix configured, the letters are removed.
    type(node, '12abc');

    expect(config.invalid).toBeUndefined();
    expect(config.newValue).toBe(12);
    expect(config.callback).toHaveBeenCalledWith(12);
  });

  it('rejects a pasted negative value with the locale minus sign below a min of 0', () => {
    const config = params({
      value: 1,
      min: 0,
      formatterParams: { locale: 'sv-SE' },
    });

    const node = numericInput(config);

    // sv-SE formats negative values with the Unicode minus sign.
    type(node, '\u22125');

    expect(config.invalid).toBe(true);
    expect(config.callback).not.toHaveBeenCalledWith(5);
  });

  it.each(['1.2.3', '1-2'])(
    'rejects a malformed value %s without formatterParams',
    (value) => {
      const config = params({ value: 1, formatterParams: null });

      const node = numericInput(config);

      type(node, value, 'change');

      expect(config.invalid).toBe(true);
    },
  );

  it('clears the prefix and suffix of an empty input on focus', () => {
    const config = params({ value: null, prefix: '£', suffix: ' m' });

    const node = numericInput(config);

    expect(node.value).toBe('£ m');

    node.dispatchEvent(new Event('focus'));

    expect(node.value).toBe('');
  });

  it('clears the prefix and suffix of a cleared input on focus', () => {
    const config = params({ value: 5, prefix: '£', suffix: ' m' });

    const node = numericInput(config);

    type(node, '', 'change');

    expect(node.value).toBe('£ m');

    node.dispatchEvent(new Event('focus'));

    expect(node.value).toBe('');
  });

  it('unformats a decimal comma edit of an initially empty input with the default locale', () => {
    const language = vi
      .spyOn(navigator, 'language', 'get')
      .mockReturnValue('de-DE');

    try {
      const config = params({ value: null, formatterParams: { options: {} } });

      const node = numericInput(config);

      type(node, '1,5', 'change');

      expect(config.callback).toHaveBeenCalledWith(1.5);
      expect(node.value).toBe('1,5');
    } finally {
      language.mockRestore();
    }
  });

  it('round trips a 0 fraction with fixed fraction digits', () => {
    const config = params({
      value: 1,
      formatterParams: {
        locale: 'de-DE',
        options: { minimumFractionDigits: 2 },
      },
    });

    const node = numericInput(config);

    type(node, '5,0', 'change');

    expect(config.callback).toHaveBeenLastCalledWith(5);
    expect(node.value).toBe('5,00');

    node.dispatchEvent(new Event('focus'));

    expect(node.value).toBe('5');

    type(node, node.value, 'change');

    expect(config.invalid).toBeUndefined();
    expect(node.value).toBe('5,00');
  });

  it('uses the numericChecks param', () => {
    const numericChecks = vi.fn(() => false);

    const config = params({ value: 1, numericChecks });

    const node = numericInput(config);

    type(node, '1,500');

    // The numericChecks method is called with the unformatted value.
    expect(numericChecks).toHaveBeenCalledWith(1500, config);
    expect(config.invalid).toBe(true);
  });

  it('sets the width to the value length with dynamicWidth', () => {
    const node = numericInput(params({ value: 12345, dynamicWidth: true }));

    // 12,345 has 6 characters.
    expect(node.style.width).toBe('7.3ch');
  });
});

describe('ui/elements/slider', () => {
  function rangeInput(node) {
    return node.querySelector('input[type=range]');
  }

  function textInput(node) {
    return node.querySelector('input[type=text]');
  }

  it('creates a range input and a numeric input', () => {
    const node = slider(
      params({ label: 'Opacity', min: 0, max: 100, val: 40 }),
    );

    expect(node.dataset.id).toBe('slider');
    expect(node.querySelector('label').textContent).toContain('Opacity');

    expect(rangeInput(node).min).toBe('0');
    expect(rangeInput(node).max).toBe('100');
    expect(rangeInput(node).step).toBe('1');
    expect(rangeInput(node).value).toBe('40');

    expect(textInput(node).value).toBe('40');
    expect(node.style.getPropertyValue('--a').trim()).toBe('40');
  });

  it('positions the range input at a pending newValue', () => {
    const config = params({ min: -100, max: 100, value: null, newValue: 0 });

    const node = slider(config);

    expect(rangeInput(node).value).toBe('0');
    expect(textInput(node).value).toBe('0');
    expect(node.style.getPropertyValue('--a').trim()).toBe('0');
    expect(config.value).toBeNull();
  });

  it('uses the data_id as group_id', () => {
    const node = slider(params({ data_id: 'opacity', min: 0, max: 1 }));

    expect(node.dataset.id).toBe('opacity');
  });

  it('updates the numeric input and calls the callback on range input', () => {
    const config = params({ min: 0, max: 100, value: 40 });

    const node = slider(config);

    type(rangeInput(node), '75');

    expect(textInput(node).value).toBe('75');
    expect(config.callback).toHaveBeenCalledWith('75');
    expect(node.style.getPropertyValue('--a').trim()).toBe('75');
  });

  it('updates the range input on a valid numeric input', () => {
    const config = params({ min: 0, max: 100, value: 40 });

    const node = slider(config);

    type(textInput(node), '60');

    expect(rangeInput(node).value).toBe('60');
    expect(config.callback).toHaveBeenCalledWith(60);
  });

  it('keeps the range input and track on a cleared numeric input', () => {
    const config = params({ min: 1, max: 100, value: 40 });

    const node = slider(config);

    type(textInput(node), '');

    expect(config.callback).toHaveBeenCalledWith(null);
    expect(rangeInput(node).value).toBe('40');
    expect(node.style.getPropertyValue('--a').trim()).toBe('40');
  });

  it('does not append the 0 fraction of a rejected value to a range input value', () => {
    const config = params({ min: 0, max: 10, step: 0.1, value: 5 });

    const node = slider(config);

    type(textInput(node), '11.0');

    expect(textInput(node).classList).toContain('invalid');

    type(rangeInput(node), '5.5');

    expect(textInput(node).value).toBe('5.5');
  });

  it('does not update the range input on an invalid numeric input', () => {
    const config = params({ min: 0, max: 100, value: 40 });

    const node = slider(config);

    type(textInput(node), '150');

    expect(rangeInput(node).value).toBe('40');
    expect(textInput(node).classList).toContain('invalid');
  });
});
