import { expect, openView, test } from './fixtures.mjs';

test.describe('default view', () => {
  test('loads the MAPP and MAPP.UI libraries from source', async ({ page }) => {
    await openView(page, 'grocery');

    const libraries = await page.evaluate(() => ({
      version: mapp.version,
      ui: typeof mapp.ui?.layers?.listview,
      ol: ol.util.VERSION,
    }));

    expect(libraries).toEqual({
      version: expect.any(String),
      ui: 'function',
      ol: '10.8.0',
    });

    expect(page.errors).toEqual([]);
  });

  test('lists the locale layers in the layers panel', async ({ page }) => {
    await openView(page, 'grocery');

    const layers = page.locator('#layers');

    await expect(layers.getByText('OSM Basemap')).toBeVisible();
    await expect(layers.getByText('Grocery', { exact: true })).toBeVisible();
  });

  test('sets the locale and view as URL params', async ({ page }) => {
    await openView(page, 'grocery');

    await expect(page).toHaveURL(/locale=grocery/);
    await expect(page).toHaveURL(/z=13/);
  });

  test('requests the locales and locale while the dictionary is loading', async ({
    page,
  }) => {
    // Hold the dictionary response so the dictionary load cannot resolve.
    let resolveDictionary;

    const dictionaryResponse = new Promise((resolve) => {
      resolveDictionary = resolve;
    });

    await page.route('**/public/dictionaries/de.json', async (route) => {
      await dictionaryResponse;
      await route.fulfill({ contentType: 'application/json', body: '{}' });
    });

    const workspaceRequests = [];

    page.on('request', (request) => {
      const url = new URL(request.url());

      if (url.pathname.startsWith('/api/workspace/locale')) {
        workspaceRequests.push(`${url.pathname}${url.search}`);
      }
    });

    await page.goto('/view?locale=grocery&language=de', {
      waitUntil: 'commit',
    });

    // The locale hook names the locale, so the locales and locale requests
    // start while the dictionary is still loading.
    await expect.poll(() => workspaceRequests.length).toBe(2);

    expect(workspaceRequests).toContain('/api/workspace/locales');

    expect(workspaceRequests).toContain(
      '/api/workspace/locale?locale=grocery&layers=true&shared_strings=true',
    );

    resolveDictionary();

    await expect(page.locator('#locations')).toBeAttached();
    expect(page.errors).toEqual([]);
  });

  test('requests the first locale of the locales list without a locale hook', async ({
    page,
  }) => {
    await page.route('**/public/dictionaries/de.json', (route) =>
      route.fulfill({ contentType: 'application/json', body: '{}' }),
    );

    const localeRequests = [];

    page.on('request', (request) => {
      const url = new URL(request.url());

      if (url.pathname === '/api/workspace/locale') {
        localeRequests.push(url.search);
      }
    });

    await page.goto('/view?language=de', { waitUntil: 'commit' });

    await expect.poll(() => localeRequests.length).toBe(1);

    expect(localeRequests[0]).toBe(
      '?locale=locale&layers=true&shared_strings=true',
    );

    await expect(page.locator('#locations')).toBeAttached();
  });
});
