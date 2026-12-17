import { describe, expect, it } from 'vitest';
import sharedThemes from '../../lib/utils/sharedThemes.mjs';

function locale() {
  return {
    key: 'test',
    sharedThemes: [[{ value: 'a', style: { fillColor: '#f00' } }]],
    layers: [
      {
        key: 'a',
        style: {
          themes: {
            brand: { field: 'brand', shared: { categories: 0 } },
            other: { field: 'other', categories: [] },
          },
        },
      },
      { key: 'b', style: { theme: { field: 'b', shared: { categories: 0 } } } },
      { key: 'c', style: { theme: 'brand' } },
      { key: 'tiles' },
    ],
  };
}

describe('utils/sharedThemes', () => {
  it('is assigned to mapp.utils', () => {
    expect(mapp.utils.sharedThemes).toBe(sharedThemes);
  });

  it('assigns the shared categories to the layer themes', () => {
    const result = sharedThemes(locale());

    const categories = [{ value: 'a', style: { fillColor: '#f00' } }];

    expect(result).toEqual({
      key: 'test',
      layers: [
        {
          key: 'a',
          style: {
            themes: {
              brand: { field: 'brand', categories },
              other: { field: 'other', categories: [] },
            },
          },
        },
        { key: 'b', style: { theme: { field: 'b', categories } } },
        { key: 'c', style: { theme: 'brand' } },
        { key: 'tiles' },
      ],
    });
  });

  it('assigns a copy to each theme', () => {
    const { layers } = sharedThemes(locale());

    const a = layers[0].style.themes.brand;
    const b = layers[1].style.theme;

    // A legend toggle assigns a null style to the category.
    a.categories[0].style = null;

    expect(b.categories[0].style).toEqual({ fillColor: '#f00' });
  });

  it('returns a locale without shared themes and an error unchanged', () => {
    const plain = { key: 'test', layers: [{ key: 'a' }] };

    expect(sharedThemes(plain)).toBe(plain);
    expect(plain).toEqual({ key: 'test', layers: [{ key: 'a' }] });

    const error = new Error('400');

    expect(sharedThemes(error)).toBe(error);
    expect(sharedThemes(null)).toBeNull();
  });
});
