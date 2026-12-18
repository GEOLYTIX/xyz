import { describe, expect, it } from 'vitest';
import categorized from '../../../lib/layer/themes/categorized.mjs';

function theme() {
  return {
    type: 'categorized',
    field: 'category',
    categories: [
      { value: 'office', style: { fillColor: '#e6194b' } },
      { value: 'city', style: { fillColor: '#4363d8' } },
      { value: 'a%20b', style: { fillColor: '#3cb44b' } },
      { value: 'hidden', style: null },
    ],
  };
}

function feature(properties, style = { fillColor: '#999', scale: 2 }) {
  return { properties, style };
}

describe('layer/themes/categorized', () => {
  it.each([
    ['office', '#e6194b'],
    ['city', '#4363d8'],
  ])('assigns the %s category style', (value, fillColor) => {
    const f = feature({ category: value });

    categorized(theme(), f);

    expect(f.style).toEqual({ fillColor, scale: 2 });
  });

  it('matches a URI encoded category value', () => {
    const f = feature({ category: 'a b' });

    categorized(theme(), f);

    expect(f.style.fillColor).toBe('#3cb44b');
  });

  it('keeps the default style without a matching category', () => {
    const f = feature({ category: 'village' });

    categorized(theme(), f);

    expect(f.style).toEqual({ fillColor: '#999', scale: 2 });
  });

  it('assigns a null style for a category with a null style', () => {
    const f = feature({ category: 'hidden' });

    categorized(theme(), f);

    expect(f.style).toBeNull();
  });

  it('returns without feature properties', () => {
    const f = { style: { fillColor: '#999' } };

    categorized(theme(), f);

    expect(f.style).toEqual({ fillColor: '#999' });
  });

  it('does not style cluster features', () => {
    const f = feature({ category: 'office', features: [{}, {}] });

    categorized(theme(), f);

    expect(f.style.fillColor).toBe('#999');
  });

  it('styles a cluster feature with a single feature', () => {
    const f = feature({ category: 'office', features: [{}] });

    categorized(theme(), f);

    expect(f.style.fillColor).toBe('#e6194b');
  });

  it.each([
    ['a number value with a number', 5, 5],
    ['a string value with a number', '5', 5],
    ['a string value with a boolean', 'true', true],
    ['a null value with null', null, null],
  ])('matches %s', (_, value, property) => {
    const t = theme();
    t.categories.push({ value, style: { fillColor: '#f00' } });

    const f = feature({ category: property });

    categorized(t, f);

    expect(f.style.fillColor).toBe('#f00');
  });

  it('does not match a number value with a string', () => {
    const t = theme();
    t.categories.push({ value: 5, style: { fillColor: '#f00' } });

    const f = feature({ category: '5' });

    categorized(t, f);

    expect(f.style.fillColor).toBe('#999');
  });

  it.each([
    ['duplicate values', ['a b', 'a b']],
    ['an encoded before a raw value', ['a%20b', 'a b']],
    ['a raw before an encoded value', ['a b', 'a%20b']],
  ])('matches the first category for %s', (_, values) => {
    const t = theme();
    t.categories = values.map((value, i) => ({
      value,
      style: { fillColor: `#00${i}` },
    }));

    const f = feature({ category: 'a b' });

    categorized(t, f);

    expect(f.style.fillColor).toBe('#000');
  });

  describe('category index', () => {
    function fillColor(t, category) {
      const f = feature({ category });

      categorized(t, f);

      // A null style hides the feature.
      return f.style === null ? 'hidden' : f.style.fillColor;
    }

    it('applies a category style changed by a legend toggle', () => {
      const t = theme();
      const [cat] = t.categories;

      expect(fillColor(t, 'office')).toBe('#e6194b');

      const { style } = cat;
      cat.style = null;

      expect(fillColor(t, 'office')).toBe('hidden');

      cat.style = style;

      expect(fillColor(t, 'office')).toBe('#e6194b');
    });

    it('is created again for a changed length or a replaced array', () => {
      const t = theme();

      expect(fillColor(t, 'village')).toBe('#999');

      t.categories.push({ value: 'village', style: { fillColor: '#f00' } });

      expect(fillColor(t, 'village')).toBe('#f00');

      t.categories = [{ value: 'village', style: { fillColor: '#0f0' } }];

      expect(fillColor(t, 'village')).toBe('#0f0');
      expect(fillColor(t, 'office')).toBe('#999');
    });

    it('is not shared between themes and not assigned to the theme', () => {
      const a = theme();
      const b = structuredClone(a);

      fillColor(a, 'office');
      a.categories[0].style = null;

      expect(fillColor(a, 'office')).toBe('hidden');
      expect(fillColor(b, 'office')).toBe('#e6194b');
      expect(b).toEqual(theme());
    });

    it('does not read the category values for every feature', () => {
      let reads = 0;

      const t = theme();
      t.categories = Array.from({ length: 100 }, (_, i) => ({
        get value() {
          reads++;
          return `brand ${i}`;
        },
        style: { fillColor: '#f00' },
      }));

      fillColor(t, 'brand 99');

      const indexed = reads;

      for (let i = 0; i < 100; i++) fillColor(t, `brand ${i}`);

      expect(reads).toBe(indexed);
    });
  });

  describe('theme.fields', () => {
    function fieldsTheme() {
      return {
        type: 'categorized',
        fields: ['shop', 'brand'],
        categories: [
          { field: 'shop', value: 'food', style: { icon: { type: 'dot' } } },
          {
            field: 'shop',
            value: 'fuel',
            style: { icon: [{ type: 'square' }, { type: 'triangle' }] },
          },
          {
            field: 'brand',
            value: 'acme',
            style: { icon: { type: 'target' } },
          },
          { field: 'brand', value: 'none', style: null },
          { field: 'brand', value: 'plain', style: { fillColor: '#f00' } },
          { field: 'brand', value: 'nostyle' },
        ],
      };
    }

    it('assigns an icon array from the categories of each field', () => {
      const f = feature({ shop: 'food', brand: 'acme' });

      categorized(fieldsTheme(), f);

      expect(f.style.icon).toEqual([{ type: 'dot' }, { type: 'target' }]);
      expect(f.style.fillColor).toBe('#999');
    });

    it('spreads an icon array category style', () => {
      const f = feature({ shop: 'fuel', brand: 'acme' });

      categorized(fieldsTheme(), f);

      expect(f.style.icon.map((icon) => icon.type)).toEqual([
        'square',
        'triangle',
        'target',
      ]);
    });

    it('assigns a null style if the category of any field has a null style', () => {
      const f = feature({ shop: 'food', brand: 'none' });

      categorized(fieldsTheme(), f);

      expect(f.style).toBeNull();
    });

    it.each([
      ['a category style without icon', 'plain'],
      ['a category without style', 'nostyle'],
      ['no matching category', 'other'],
    ])('skips %s', (_, brand) => {
      const f = feature({ shop: 'food', brand });

      categorized(fieldsTheme(), f);

      expect(f.style.icon).toEqual([{ type: 'dot' }]);
    });

    it('matches a value only for the field of the category', () => {
      const t = fieldsTheme();
      t.categories.push({
        field: 'brand',
        value: 'food',
        style: { icon: { type: 'circle' } },
      });

      const shop = feature({ shop: 'food', brand: 'fuel' });
      const brand = feature({ shop: 'acme', brand: 'food' });

      categorized(t, shop);
      categorized(t, brand);

      expect(shop.style.icon).toEqual([{ type: 'dot' }]);
      expect(brand.style.icon).toEqual([{ type: 'circle' }]);
    });

    it('skips a field without categories', () => {
      const t = fieldsTheme();
      t.fields.push('format');

      const f = feature({ shop: 'food', format: 'food' });

      categorized(t, f);

      expect(f.style.icon).toEqual([{ type: 'dot' }]);
    });

    it('does not apply the theme.field', () => {
      const t = fieldsTheme();
      t.field = 'shop';
      t.categories.push({ value: 'food', style: { fillColor: '#f00' } });

      const f = feature({ shop: 'food' });

      categorized(t, f);

      expect(f.style.fillColor).toBe('#999');
      expect(f.style.icon).toEqual([{ type: 'dot' }]);
    });
  });
});
