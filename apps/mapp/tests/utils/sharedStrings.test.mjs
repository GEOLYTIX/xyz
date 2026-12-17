import { describe, expect, it } from 'vitest';
import sharedStrings from '../../lib/utils/sharedStrings.mjs';

describe('utils/sharedStrings', () => {
  it('is assigned to mapp.utils', () => {
    expect(mapp.utils.sharedStrings).toBe(sharedStrings);
  });

  it('replaces the references with the strings', () => {
    const locale = {
      key: 'test',
      sharedStrings: ['<svg/>', 'text'],
      description: { $string: 1 },
      layers: [
        {
          key: 'a',
          filter: null,
          style: {
            theme: {
              categories: [
                { value: 1, style: { icon: { svg: { $string: 0 } } } },
              ],
            },
          },
        },
        { key: 'b', icons: [{ $string: 0 }, 'other', { $string: 1 }] },
      ],
    };

    expect(sharedStrings(locale)).toBe(locale);

    expect(locale).toEqual({
      key: 'test',
      description: 'text',
      layers: [
        {
          key: 'a',
          filter: null,
          style: {
            theme: {
              categories: [{ value: 1, style: { icon: { svg: '<svg/>' } } }],
            },
          },
        },
        { key: 'b', icons: ['<svg/>', 'other', 'text'] },
      ],
    });
  });

  it('returns a locale without shared strings and an error unchanged', () => {
    const plain = { key: 'test', layers: [{ key: 'a' }] };

    expect(sharedStrings(plain)).toBe(plain);
    expect(plain).toEqual({ key: 'test', layers: [{ key: 'a' }] });

    const error = new Error('400');

    expect(sharedStrings(error)).toBe(error);
    expect(sharedStrings(null)).toBeNull();
  });
});
