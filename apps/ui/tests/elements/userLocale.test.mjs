import { describe, expect, it, vi } from 'vitest';
import { mockUserLocale } from './_helpers.mjs';

const { userLocale } = mapp.ui.elements;

/**
Returns a mapview stub with a locale.
*/
function mapview(locale = {}) {
  return {
    locale: { key: 'grocery', name: 'Grocery', workspace: 'ws', ...locale },
  };
}

/**
Returns the text and href of the userlocale links in the panel.
*/
function links(panel) {
  return [...panel.querySelectorAll('.user-locales li a')].map((a) => [
    a.textContent,
    a.getAttribute('href'),
  ]);
}

describe('ui/elements/userLocale', () => {
  it('creates a panel with the decoded locale name in the input', () => {
    const { list } = mockUserLocale();

    const params = {};

    const panel = userLocale(params, mapview({ name: 'My%20View' }));

    expect(panel).toBe(params.panel);
    expect(params.localeInput.value).toBe('My View');
    expect(panel.querySelector('h3').textContent).toBe(
      mapp.dictionary.user_locale_save,
    );
    expect(list).toHaveBeenCalledWith('ws');
  });

  it('lists the userlocales with links and delete buttons', async () => {
    mockUserLocale([
      { key: 'grocery', name: 'First%20View' },
      { key: 'scratch', name: 'Second' },
    ]);

    const params = {};

    userLocale(params, mapview());

    await vi.waitFor(() => expect(links(params.panel)).toHaveLength(2));

    expect(links(params.panel)).toEqual([
      // The encoded name is encoded again for the url param.
      ['First View', `${mapp.host}?locale=grocery&userlocale=First%2520View`],
      ['Second', `${mapp.host}?locale=scratch&userlocale=Second`],
    ]);

    expect(params.ulLocales.querySelector('h3').textContent).toBe(
      mapp.dictionary.user_locale_desc,
    );
    expect(params.ulLocales.querySelectorAll('li button')).toHaveLength(2);
  });

  it('renders an empty list without userlocales', async () => {
    const { list } = mockUserLocale();

    const params = {};

    userLocale(params, mapview());

    // A placeholder the empty-list render must replace.
    params.ulLocales.append(document.createElement('ul'));

    await vi.waitFor(() => expect(list).toHaveResolved());

    await vi.waitFor(() =>
      expect(params.ulLocales.querySelector('ul')).toBeNull(),
    );
    expect(params.ulLocales.children).toHaveLength(1);
    expect(params.ulLocales.firstElementChild.tagName).toBe('DIV');
    expect(params.ulLocales.textContent.trim()).toBe('');
  });

  it('saves the locale with the encoded name from the input', async () => {
    const { list, putLocale } = mockUserLocale();

    const params = {};

    const mv = mapview();

    userLocale(params, mv);

    params.localeInput.value = 'My View';

    list.mockResolvedValue([{ key: 'grocery', name: 'My%20View' }]);

    params.panel.querySelector('button').click();

    // The panel is disabled while the locale is saved.
    expect(params.panel.classList).toContain('disabled');

    await vi.waitFor(() => expect(links(params.panel)).toHaveLength(1));

    expect(putLocale).toHaveBeenCalledWith(mv);
    expect(mv.locale.name).toBe('My%20View');
    expect(params.panel.classList).not.toContain('disabled');
    expect(links(params.panel)[0][0]).toBe('My View');
  });

  it('removes a userlocale with the delete button', async () => {
    const { list, remove } = mockUserLocale([
      { key: 'grocery', name: 'Old' },
      { key: 'grocery', name: 'Keep' },
    ]);

    const params = {};

    const mv = mapview();

    userLocale(params, mv);

    await vi.waitFor(() => expect(links(params.panel)).toHaveLength(2));

    list.mockResolvedValue([{ key: 'grocery', name: 'Keep' }]);

    params.ulLocales.querySelector('li button').click();

    expect(params.panel.classList).toContain('disabled');

    await vi.waitFor(() => expect(links(params.panel)).toHaveLength(1));

    expect(remove).toHaveBeenCalledWith(mv.locale);
    expect(mv.locale.name).toBe('Old');
    expect(links(params.panel)[0][0]).toBe('Keep');
    expect(params.panel.classList).not.toContain('disabled');
  });

  it('keeps the panel disabled until the list is rendered after a remove', async () => {
    const { list } = mockUserLocale([{ key: 'grocery', name: 'Old' }]);

    const params = {};

    userLocale(params, mapview());

    await vi.waitFor(() => expect(links(params.panel)).toHaveLength(1));

    let resolveList;
    list.mockReturnValue(
      new Promise((resolve) => {
        resolveList = resolve;
      }),
    );

    params.ulLocales.querySelector('li button').click();

    await vi.waitFor(() => expect(list).toHaveBeenCalledTimes(2));

    expect(params.panel.classList).toContain('disabled');

    resolveList([]);

    await vi.waitFor(() =>
      expect(params.panel.classList).not.toContain('disabled'),
    );
    expect(links(params.panel)).toHaveLength(0);
  });

  it('enables the panel if the locale could not be saved', async () => {
    const { list, putLocale } = mockUserLocale();

    const consoleError = vi
      .spyOn(console, 'error')
      .mockImplementation(() => {});

    const err = new Error('QuotaExceededError');

    putLocale.mockResolvedValue(err);

    const params = {};

    userLocale(params, mapview());

    params.panel.querySelector('button').click();

    await vi.waitFor(() =>
      expect(params.panel.classList).not.toContain('disabled'),
    );

    expect(consoleError).toHaveBeenCalledWith(err);
    // The list is not rendered again after a failed save.
    expect(list).toHaveBeenCalledOnce();
  });

  it('enables the panel if the list fails after a save or remove', async () => {
    const { list } = mockUserLocale([{ key: 'grocery', name: 'Old' }]);

    const consoleError = vi
      .spyOn(console, 'error')
      .mockImplementation(() => {});

    const params = {};

    userLocale(params, mapview());

    await vi.waitFor(() => expect(links(params.panel)).toHaveLength(1));

    const err = new Error('getAll failed');

    list.mockRejectedValue(err);

    // Save
    params.panel.querySelector('button').click();

    expect(params.panel.classList).toContain('disabled');

    await vi.waitFor(() =>
      expect(params.panel.classList).not.toContain('disabled'),
    );

    // Remove
    params.ulLocales.querySelector('li button').click();

    expect(params.panel.classList).toContain('disabled');

    await vi.waitFor(() =>
      expect(params.panel.classList).not.toContain('disabled'),
    );

    expect(consoleError).toHaveBeenCalledTimes(2);
    expect(consoleError).toHaveBeenCalledWith(err);
  });

  it('enables the panel if the remove fails', async () => {
    const { remove } = mockUserLocale([{ key: 'grocery', name: 'Old' }]);

    const consoleError = vi
      .spyOn(console, 'error')
      .mockImplementation(() => {});

    const err = new Error('delete failed');

    remove.mockRejectedValue(err);

    const params = {};

    userLocale(params, mapview());

    await vi.waitFor(() => expect(links(params.panel)).toHaveLength(1));

    params.ulLocales.querySelector('li button').click();

    await vi.waitFor(() =>
      expect(params.panel.classList).not.toContain('disabled'),
    );

    expect(consoleError).toHaveBeenCalledWith(err);
  });
});
