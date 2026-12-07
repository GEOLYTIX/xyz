import { describe, expect, it, onTestFinished, vi } from 'vitest';
import { stubEntry } from './_helpers.mjs';

const { ping } = mapp.ui.locations.entries;

describe('ui/locations/entries/ping', () => {
  it('writes the error to the textarea if the ping query fails', async () => {
    vi.spyOn(mapp.utils, 'xhr').mockResolvedValue(new Error('query failed'));

    const consoleError = vi
      .spyOn(console, 'error')
      .mockImplementation(() => {});

    const { entry } = stubEntry({ query: 'status', successCondition: 'done' });

    const textarea = ping(entry);

    await vi.waitFor(() =>
      expect(textarea.value).toBe('Ping failed: query failed'),
    );

    expect(consoleError).toHaveBeenCalledWith(new Error('query failed'));
  });

  it('pings the query and writes the response to the textarea', async () => {
    const xhr = vi.spyOn(mapp.utils, 'xhr').mockResolvedValue('done');

    const { entry } = stubEntry({
      query: 'status',
      queryparams: { field: 'status' },
      successCondition: 'done',
    });

    const textarea = ping(entry);

    expect(textarea).toBe(entry.textarea);
    expect(textarea.tagName).toBe('TEXTAREA');
    expect(textarea.classList).toContain('val');

    await vi.waitFor(() => expect(textarea.value).toBe('done'));

    const url = new URL(xhr.mock.calls[0][0].url);

    expect(url.searchParams.get('template')).toBe('status');
    expect(url.searchParams.get('field')).toBe('status');
  });

  it('returns the textarea without another ping', () => {
    const xhr = vi.spyOn(mapp.utils, 'xhr').mockResolvedValue('done');

    const { entry } = stubEntry({ query: 'status', successCondition: 'done' });

    const textarea = ping(entry);

    expect(ping(entry)).toBe(textarea);
    expect(xhr).toHaveBeenCalledTimes(1);
  });

  it('keeps a custom callback', async () => {
    vi.spyOn(mapp.utils, 'xhr').mockResolvedValue('done');

    const callback = vi.fn();

    const { entry } = stubEntry({
      query: 'status',
      successCondition: 'done',
      callback,
    });

    ping(entry);

    await vi.waitFor(() =>
      expect(callback).toHaveBeenCalledWith('done', entry),
    );

    expect(entry.textarea.value).toBe('');
  });

  it('stops the ping when the location is removed', async () => {
    vi.useFakeTimers();
    onTestFinished(() => vi.useRealTimers());

    const xhr = vi.spyOn(mapp.utils, 'xhr').mockResolvedValue('pending');

    const { entry, location } = stubEntry({
      query: 'status',
      successCondition: 'done',
      interval: 1000,
    });

    ping(entry);

    await vi.advanceTimersByTimeAsync(1000);

    expect(xhr).toHaveBeenCalledTimes(2);
    expect(entry.textarea.value).toBe('pending');

    expect(location.removeCallbacks).toHaveLength(1);

    location.removeCallbacks[0]();

    expect(entry.callback).toBe(false);

    await vi.advanceTimersByTimeAsync(5000);

    // The ping scheduled before the remove makes one more request and then resolves without scheduling another.
    expect(xhr).toHaveBeenCalledTimes(3);
  });
});
