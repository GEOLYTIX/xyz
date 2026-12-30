import { describe, expect, it } from 'vitest';
import { stubEntry } from './_helpers.mjs';

const { numeric } = mapp.ui.locations.entries;

/**
Creates an integer entry with a range edit config and the limits from the slider test asset.
*/
function rangeEntry(params = {}) {
  return stubEntry({
    type: 'integer',
    formatterParams: null,
    edit: { range: true },
    min: -100000,
    max: 10000,
    ...params,
  });
}

function isSlider(node) {
  return node.classList.contains('input-range');
}

describe('ui/locations/entries/numeric', () => {
  describe('range edit', () => {
    it('returns the numeric input for a null value without default', () => {
      const { entry } = rangeEntry({ value: null });

      const node = numeric(entry);

      expect(isSlider(node)).toBe(false);
      expect(node.type).toBe('text');
      expect(entry.value).toBeNull();
    });

    // Clearing the numeric input assigns a null newValue.
    it('returns the numeric input for a null value with a null newValue', () => {
      const { entry } = rangeEntry({ value: null, newValue: null });

      const node = numeric(entry);

      expect(isSlider(node)).toBe(false);
      expect(entry.value).toBeNull();
    });

    // A pending clear must not fall back to the stored value.
    it('returns the numeric input for a stored value with a null newValue', () => {
      const { entry } = rangeEntry({ value: 500, newValue: null });

      const node = numeric(entry);

      expect(isSlider(node)).toBe(false);
      expect(node.value).toBe('');
      expect(entry.value).toBe(500);
    });

    it('returns a slider at the newValue from a default', () => {
      const { entry } = rangeEntry({ value: null, newValue: 0 });

      const node = numeric(entry);

      expect(isSlider(node)).toBe(true);
      expect(node.querySelector('input[type=range]').value).toBe('0');
      expect(node.querySelector('input[type=text]').value).toBe('0');
      expect(node.style.getPropertyValue('--a').trim()).toBe('0');
      expect(entry.value).toBeNull();
    });

    it('returns a slider for a value in range', () => {
      const { entry } = rangeEntry({ value: 500 });

      const node = numeric(entry);

      expect(isSlider(node)).toBe(true);
      expect(node.querySelector('input[type=range]').value).toBe('500');
      expect(node.style.getPropertyValue('--a').trim()).toBe('500');
    });

    it.each([-100000, 10000])(
      'returns a slider for the limit value %d',
      (value) => {
        const { entry } = rangeEntry({ value });

        expect(isSlider(numeric(entry))).toBe(true);
      },
    );

    it('returns the numeric input for a value out of range', () => {
      const { entry } = rangeEntry({ value: 20000 });

      expect(isSlider(numeric(entry))).toBe(false);
    });
  });

  // https://github.com/GEOLYTIX/xyz/issues/3033
  describe('limits', () => {
    it('keeps a min and max of 0 as edit limits', () => {
      const { entry } = stubEntry({
        type: 'integer',
        edit: {},
        value: 5,
        min: 0,
      });

      numeric(entry);

      expect(entry.edit.min).toBe(0);

      const { entry: negative } = stubEntry({
        type: 'integer',
        edit: {},
        value: -5,
        max: 0,
      });

      numeric(negative);

      expect(negative.edit.max).toBe(0);
    });

    it('marks a negative value as invalid with a min of 0', () => {
      const { changes, entry } = stubEntry({
        type: 'integer',
        formatterParams: null,
        edit: {},
        value: 5,
        min: 0,
      });

      const node = numeric(entry);

      node.value = '-5';
      node.dispatchEvent(new Event('input'));

      expect(node.classList).toContain('invalid');
      expect(entry.newValue).toBeUndefined();
      expect(changes).toHaveLength(1);
    });
  });

  describe('step', () => {
    it('keeps a configured step', () => {
      const { entry } = rangeEntry({ type: 'numeric', value: 10, step: 5 });

      const node = numeric(entry);

      expect(entry.step).toBe(5);
      expect(node.querySelector('input[type=range]').step).toBe('5');
    });

    it('defaults the step to 1 for integer entries', () => {
      const { entry } = rangeEntry({ value: 10 });

      numeric(entry);

      expect(entry.step).toBe(1);
    });

    it('defaults the step to 0.1 for numeric entries', () => {
      const { entry } = rangeEntry({ type: 'numeric', value: 10 });

      numeric(entry);

      expect(entry.step).toBe(0.1);
    });
  });
});
