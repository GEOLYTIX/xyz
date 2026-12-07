import { afterEach, describe, expect, it, vi } from 'vitest';
import copyToClipboard from '../../lib/utils/copyToClipboard.mjs';

afterEach(() => {
  vi.restoreAllMocks();
});

describe('utils/copyToClipboard', () => {
  it('writes the text to the clipboard', async () => {
    const writeText = vi
      .spyOn(navigator.clipboard, 'writeText')
      .mockResolvedValue();

    await copyToClipboard('text');

    expect(writeText).toHaveBeenCalledWith('text');
  });

  it('logs a failed write to the clipboard', async () => {
    const err = new Error('denied');

    vi.spyOn(navigator.clipboard, 'writeText').mockRejectedValue(err);

    const consoleError = vi
      .spyOn(console, 'error')
      .mockImplementation(() => {});

    await expect(copyToClipboard('text')).resolves.toBeUndefined();

    expect(consoleError).toHaveBeenCalledWith(err);
  });
});
