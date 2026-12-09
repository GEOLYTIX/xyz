/**
Tests for the cloudinary entry types: image, images and documents.

The XYZ sign API and the Cloudinary API are stubbed. The mapp.utils.xhr stub answers a /api/sign/cloudinary request with a signed URL and a /api/query request with an empty object. The fetch stub answers the upload and destroy requests to the signed URL.

The signer itself is tested with the Cloudinary API in the XYZ API tests, see apps/xyz/tests/mod/sign/cloudinary.test.mjs.
*/

import { describe, expect, it, vi } from 'vitest';
import { append, stubEntry } from './_helpers.mjs';

const { documents, image, images } = mapp.ui.locations.entries;

const SIGNED_URL = 'https://api.cloudinary.com/v1_1/xyz-test/signed';

const RES = 'https://res.cloudinary.com/xyz-test/image/upload/v1/folder';

/**
Creates a cloudinary entry with a stub location which can be updated with the query API.
*/
function cloudinaryEntry(params) {
  const { entry, location } = stubEntry({
    cloudinary_folder: 'folder',
    field: 'photo',
    node: append(document.createElement('div')),
    title: 'Photo',
    ...params,
  });

  mapp.location.decorate(location);

  Object.assign(location, {
    id: 1,
    table: 'example.scratch_location',
    updateTemplate: 'location_update',
  });

  Object.assign(location.layer, {
    key: 'scratch_location',
  });

  location.layer.mapview.locale = { key: 'scratch' };

  return entry;
}

/**
Stubs the sign and query requests with mapp.utils.xhr and the Cloudinary requests with fetch.

@param {Object} [options]
@param {*} [options.signed] The response of the sign request.
@param {Response} [options.response] The response of the Cloudinary request.
@returns {Object} The xhr and fetch mocks, and the sign and query request params.
*/
function stubRequests({
  signed = SIGNED_URL,
  response = Response.json({ secure_url: `${RES}/new.jpg` }),
} = {}) {
  const xhr = vi
    .spyOn(mapp.utils, 'xhr')
    .mockImplementation(async (params) =>
      params.url.includes('/api/sign/cloudinary') ? signed : {},
    );

  // A response body can only be read once, so each request gets a clone.
  const fetch = vi
    .spyOn(globalThis, 'fetch')
    .mockImplementation(async () => response.clone());

  const requests = (path) =>
    xhr.mock.calls
      .map(([params]) => params)
      .filter((params) => params.url.includes(path));

  return {
    fetch,
    query: () => requests('/api/query'),
    sign: () =>
      requests('/api/sign/cloudinary').map((params) =>
        Object.fromEntries(new URL(params.url).searchParams),
      ),
    xhr,
  };
}

/**
Resolves with a PNG file of the given size.
*/
async function pngFile(name, width, height) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;

  const blob = await new Promise((resolve) => canvas.toBlob(resolve));

  return new File([blob], name, { type: 'image/png' });
}

/**
Selects the file in the file input of the node.
*/
function selectFile(node, file) {
  const input = node.querySelector('input[type=file]');

  const dataTransfer = new DataTransfer();
  dataTransfer.items.add(file);
  input.files = dataTransfer.files;

  input.dispatchEvent(new Event('change'));
}

/**
Resolves with the size of the image of a data URL.
*/
async function imageSize(dataURL) {
  const img = new Image();
  img.src = dataURL;
  await img.decode();
  return { height: img.naturalHeight, width: img.naturalWidth };
}

describe('ui/locations/entries/cloudinary', () => {
  describe('image', () => {
    it('returns the image with a delete button for an editable entry', () => {
      const entry = cloudinaryEntry({
        edit: true,
        type: 'image',
        value: `${RES}/photo.jpg`,
      });

      const node = image(entry);

      expect(node.classList).toContain('img-item');
      expect(node.querySelector('img').src).toBe(`${RES}/photo.jpg`);

      const button = node.querySelector('button.delete');

      expect(button.dataset.name).toBe('photo');
      expect(button.dataset.src).toBe(`${RES}/photo.jpg`);
    });

    it('returns the image without a delete button for a readonly entry', () => {
      const entry = cloudinaryEntry({
        type: 'image',
        value: `${RES}/photo.jpg`,
      });

      const node = image(entry);

      expect(node.querySelector('img').src).toBe(`${RES}/photo.jpg`);
      expect(node.querySelector('button')).toBeNull();
    });

    it('returns an upload zone for an editable entry without value', () => {
      const node = image(cloudinaryEntry({ edit: true, type: 'image' }));

      expect(node.classList).toContain('drag_and_drop_zone');

      const input = node.querySelector('input[type=file]');

      expect(input.accept).toBe('image/*;capture=camera');
    });

    it('returns nothing for a readonly entry without value', () => {
      expect(image(cloudinaryEntry({ type: 'image' }))).toBeUndefined();
    });
  });

  describe('images', () => {
    it('returns a grid of the images with an upload zone', () => {
      const entry = cloudinaryEntry({
        edit: true,
        type: 'images',
        value: [`${RES}/a.jpg`, `${RES}/b.png`],
      });

      const node = images(entry);

      expect(node.classList).toContain('images-grid');

      expect([...node.querySelectorAll('img')].map((img) => img.src)).toEqual([
        `${RES}/a.jpg`,
        `${RES}/b.png`,
      ]);

      expect(
        [...node.querySelectorAll('button.delete')].map((b) => b.dataset.name),
      ).toEqual(['a', 'b']);

      expect(node.lastElementChild.classList).toContain('drag_and_drop_zone');
    });

    it('returns the images without delete buttons for a readonly entry', () => {
      const node = images(
        cloudinaryEntry({ type: 'images', value: [`${RES}/a.jpg`] }),
      );

      expect(node.querySelectorAll('img')).toHaveLength(1);
      expect(node.querySelector('button')).toBeNull();
      expect(node.querySelector('.drag_and_drop_zone')).toBeNull();
    });

    it('returns nothing for a readonly entry without value', () => {
      expect(images(cloudinaryEntry({ type: 'images' }))).toBeUndefined();
    });
  });

  describe('documents', () => {
    it('returns the upload zone and links to the documents', () => {
      const entry = cloudinaryEntry({
        edit: true,
        type: 'documents',
        value: [`${RES}/report.pdf`],
      });

      const node = documents(entry);

      expect(node.firstElementChild.classList).toContain('drag_and_drop_zone');

      const anchor = node.querySelector('a');

      expect(anchor.href).toBe(`${RES}/report.pdf`);
      expect(anchor.target).toBe('_blank');
      expect(anchor.textContent).toBe('report');

      const button = node.querySelector('button.delete');

      expect(button.dataset.name).toBe('report');
      expect(button.dataset.href).toBe(`${RES}/report.pdf`);
    });

    it('returns the links without delete buttons for a readonly entry', () => {
      const node = documents(
        cloudinaryEntry({ type: 'documents', value: [`${RES}/report.pdf`] }),
      );

      expect(node.querySelectorAll('a')).toHaveLength(1);
      expect(node.querySelector('button')).toBeNull();
    });

    it('returns nothing for a readonly entry without value', () => {
      expect(documents(cloudinaryEntry({ type: 'documents' }))).toBeUndefined();
    });
  });

  describe('upload', () => {
    it('releases its lock after signing fails without releasing another lock', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => {});
      let finishSign;
      vi.spyOn(mapp.utils, 'xhr').mockImplementation(
        () => new Promise((resolve) => (finishSign = resolve)),
      );

      const entry = cloudinaryEntry({ edit: true, type: 'documents' });
      const release = entry.location.lock('other');

      selectFile(documents(entry), new File(['x'], 'a.pdf'));
      expect(Object.values(entry.location.locks)).toContain(
        'cloudinary_upload',
      );

      await vi.waitFor(() => expect(finishSign).toBeTypeOf('function'));
      finishSign(new Error('not configured'));

      await vi.waitFor(() =>
        expect(Object.values(entry.location.locks)).toEqual(['other']),
      );
      expect(entry.location.view.inert).toBe(true);
      expect(entry.location.view.classList).toContain('disabled');

      release();
      expect(entry.location.view.inert).toBe(false);
    });

    it('uploads a resized image and updates the location', async () => {
      const requests = stubRequests();

      const entry = cloudinaryEntry({
        edit: true,
        max_size: 64,
        type: 'image',
      });

      selectFile(image(entry), await pngFile('photo.png', 128, 32));

      await vi.waitFor(() => expect(requests.query()).toHaveLength(1));

      expect(requests.sign()).toEqual([
        {
          folder: 'folder',
          public_id: expect.stringMatching(/^photo@\d{13}$/),
        },
      ]);

      const [url, init] = requests.fetch.mock.calls[0];

      expect(url).toBe(SIGNED_URL);
      expect(init.method).toBe('post');

      // The image is uploaded as a JPEG data URL with the max_size applied to its longest side.
      const file = init.body.get('file');

      expect(file).toMatch(/^data:image\/jpeg;base64,/);
      expect(await imageSize(file)).toEqual({ height: 16, width: 64 });

      expect(entry.value).toBe(`${RES}/new.jpg`);

      const query = requests.query()[0];

      expect(query.method).toBe('POST');
      expect(JSON.parse(query.body)).toEqual({ photo: `${RES}/new.jpg` });
      expect(Object.fromEntries(new URL(query.url).searchParams)).toEqual({
        id: '1',
        layer: 'scratch_location',
        locale: 'scratch',
        table: 'example.scratch_location',
        template: 'location_update',
      });

      // The entry node is rendered with the uploaded image.
      expect(entry.node.querySelector('.label').textContent).toBe('Photo');
      expect(entry.node.querySelector('img').src).toBe(`${RES}/new.jpg`);
      expect(entry.location.view.classList).not.toContain('disabled');
    });

    it('applies the default max_size of 1024', async () => {
      const requests = stubRequests();

      const entry = cloudinaryEntry({ edit: true, type: 'image' });

      selectFile(image(entry), await pngFile('tall.png', 10, 2048));

      await vi.waitFor(() => expect(requests.query()).toHaveLength(1));

      expect(entry.max_size).toBe(1024);

      const file = requests.fetch.mock.calls[0][1].body.get('file');

      expect(await imageSize(file)).toEqual({ height: 1024, width: 5 });
    });

    it('gives uploads of the same file name different public_ids', async () => {
      const requests = stubRequests();

      // Camera captures are commonly all named image.jpg.
      const first = cloudinaryEntry({ edit: true, type: 'image' });

      selectFile(image(first), await pngFile('image.jpg', 8, 8));

      await vi.waitFor(() => expect(requests.query()).toHaveLength(1));

      const second = cloudinaryEntry({ edit: true, type: 'image' });

      selectFile(image(second), await pngFile('image.jpg', 8, 8));

      await vi.waitFor(() => expect(requests.query()).toHaveLength(2));

      const [a, b] = requests.sign().map((params) => params.public_id);

      expect(a).toMatch(/^image@\d{13}$/);
      expect(b).toMatch(/^image@\d{13}$/);
      expect(a).not.toEqual(b);
    });

    it('keeps the file name as public_id with suffix_date false', async () => {
      const requests = stubRequests();

      const entry = cloudinaryEntry({
        edit: true,
        suffix_date: false,
        type: 'image',
      });

      selectFile(image(entry), await pngFile('photo.png', 8, 8));

      await vi.waitFor(() => expect(requests.query()).toHaveLength(1));

      expect(requests.sign()[0].public_id).toBe('photo');
    });

    it('adds an uploaded image to the images', async () => {
      const requests = stubRequests();

      const entry = cloudinaryEntry({
        edit: true,
        type: 'images',
        value: [`${RES}/a.jpg`],
      });

      selectFile(images(entry), await pngFile('b.png', 8, 8));

      await vi.waitFor(() => expect(requests.query()).toHaveLength(1));

      expect(entry.value).toEqual([`${RES}/a.jpg`, `${RES}/new.jpg`]);
      expect(entry.node.querySelectorAll('img')).toHaveLength(2);
    });

    // The upload zone of each entry type uploads a dropped file.
    for (const [type, method, public_id, value] of [
      ['image', image, /^dropped@\d{13}$/, `${RES}/new.jpg`],
      ['images', images, /^dropped@\d{13}$/, [`${RES}/new.jpg`]],
      [
        'documents',
        documents,
        /^dropped-[\d-]+T[\d:]+\.png$/,
        [`${RES}/new.jpg`],
      ],
    ]) {
      it(`uploads a file dropped on the ${type} upload zone`, async () => {
        const requests = stubRequests();

        const entry = cloudinaryEntry({ edit: true, type });

        const dataTransfer = new DataTransfer();
        dataTransfer.items.add(await pngFile('dropped.png', 8, 8));

        const drop = new DragEvent('drop', { cancelable: true, dataTransfer });

        const node = method(entry);

        // The image entry returns the zone, the images and documents entries return the zone in a container.
        const zone = node.matches('.drag_and_drop_zone')
          ? node
          : node.querySelector('.drag_and_drop_zone');

        zone.dispatchEvent(drop);

        expect(drop.defaultPrevented).toBe(true);

        await vi.waitFor(() => expect(requests.query()).toHaveLength(1));

        expect(requests.sign()[0].public_id).toMatch(public_id);
        expect(entry.value).toEqual(value);
      });
    }

    it('uploads a document as data URL', async () => {
      const requests = stubRequests({
        response: Response.json({ secure_url: `${RES}/notes.txt` }),
      });

      const entry = cloudinaryEntry({ edit: true, type: 'documents' });

      selectFile(
        documents(entry),
        new File(['hello'], 'notes.txt', { type: 'text/plain' }),
      );

      await vi.waitFor(() => expect(requests.query()).toHaveLength(1));

      // The public_id has a month-dayThour:minute stamp before the file extension.
      expect(requests.sign()[0].public_id).toMatch(
        /^notes-\d{1,2}-\d{1,2}T\d{1,2}:\d{1,2}\.txt$/,
      );

      const file = requests.fetch.mock.calls[0][1].body.get('file');

      expect(file).toBe(`data:text/plain;base64,${btoa('hello')}`);

      expect(entry.value).toEqual([`${RES}/notes.txt`]);
      expect(entry.node.querySelector('a').href).toBe(`${RES}/notes.txt`);
    });

    it('alerts and enables the view when the upload fails', async () => {
      const requests = stubRequests({
        response: new Response('Invalid Signature', { status: 401 }),
      });

      const alert = vi
        .spyOn(mapp.ui.elements, 'alert')
        .mockImplementation(() => {});

      const entry = cloudinaryEntry({ edit: true, type: 'image' });

      selectFile(image(entry), await pngFile('photo.png', 8, 8));

      await vi.waitFor(() => expect(alert).toHaveBeenCalled());

      expect(alert).toHaveBeenCalledWith('Cloudinary Image upload failed!');
      expect(entry.value).toBeUndefined();
      expect(requests.query()).toHaveLength(0);
      expect(entry.location.view.classList).not.toContain('disabled');
    });

    it('alerts when the document upload fails', async () => {
      stubRequests({ response: new Response('', { status: 500 }) });

      const alert = vi
        .spyOn(mapp.ui.elements, 'alert')
        .mockImplementation(() => {});

      const entry = cloudinaryEntry({ edit: true, type: 'documents' });

      selectFile(documents(entry), new File(['x'], 'a.pdf'));

      await vi.waitFor(() =>
        expect(alert).toHaveBeenCalledWith(
          'Cloudinary Document upload failed!',
        ),
      );

      expect(entry.location.view.classList).not.toContain('disabled');
    });

    it('does not upload without a signed URL', async () => {
      const error = vi.spyOn(console, 'error').mockImplementation(() => {});

      const requests = stubRequests({ signed: new Error('not configured') });

      const entry = cloudinaryEntry({ edit: true, type: 'image' });

      selectFile(image(entry), await pngFile('photo.png', 8, 8));

      await vi.waitFor(() => expect(error).toHaveBeenCalled());

      expect(error.mock.calls[0][0].message).toBe('not configured');
      expect(requests.fetch).not.toHaveBeenCalled();
      expect(entry.location.view.classList).not.toContain('disabled');
    });

    it('does not upload a document without a signed URL', async () => {
      const error = vi.spyOn(console, 'error').mockImplementation(() => {});

      const requests = stubRequests({ signed: new Error('not configured') });

      const entry = cloudinaryEntry({ edit: true, type: 'documents' });

      selectFile(documents(entry), new File(['x'], 'a.pdf'));

      await vi.waitFor(() => expect(error).toHaveBeenCalled());

      expect(requests.fetch).not.toHaveBeenCalled();
      expect(entry.location.view.classList).not.toContain('disabled');
    });

    it('adds an uploaded document to the documents', async () => {
      const requests = stubRequests({
        response: Response.json({ secure_url: `${RES}/b.pdf` }),
      });

      const entry = cloudinaryEntry({
        edit: true,
        type: 'documents',
        value: [`${RES}/a.pdf`],
      });

      selectFile(documents(entry), new File(['x'], 'b.pdf'));

      await vi.waitFor(() => expect(requests.query()).toHaveLength(1));

      expect(entry.value).toEqual([`${RES}/a.pdf`, `${RES}/b.pdf`]);
      expect(entry.node.querySelectorAll('a')).toHaveLength(2);
    });

    it('does nothing without a file', () => {
      const requests = stubRequests();

      const entry = cloudinaryEntry({ edit: true, type: 'image' });

      image(entry)
        .querySelector('input[type=file]')
        .dispatchEvent(new Event('change'));

      expect(requests.xhr).not.toHaveBeenCalled();
      expect(entry.location.view.classList).not.toContain('disabled');
    });
  });

  describe('trash', () => {
    it('destroys the image and updates the location', async () => {
      const confirm = vi
        .spyOn(mapp.ui.elements, 'confirm')
        .mockResolvedValue(true);

      const requests = stubRequests({
        response: Response.json({ result: 'ok' }),
      });

      const entry = cloudinaryEntry({
        edit: true,
        type: 'image',
        value: `${RES}/photo.jpg`,
      });

      image(entry).querySelector('button.delete').click();

      await vi.waitFor(() => expect(requests.query()).toHaveLength(1));

      expect(confirm).toHaveBeenCalledWith({
        text: mapp.dictionary.remove_image_confirm,
      });

      expect(requests.sign()).toEqual([
        { destroy: 'true', folder: 'folder', public_id: 'photo' },
      ]);

      expect(requests.fetch).toHaveBeenCalledWith(SIGNED_URL, {
        method: 'post',
      });

      expect(entry.value).toBeNull();
      expect(JSON.parse(requests.query()[0].body)).toEqual({ photo: null });

      // The upload zone is rendered for the entry without value.
      expect(entry.node.querySelector('.drag_and_drop_zone')).not.toBeNull();
    });

    it('removes a destroyed image from the images', async () => {
      vi.spyOn(mapp.ui.elements, 'confirm').mockResolvedValue(true);

      const requests = stubRequests({
        response: Response.json({ result: 'ok' }),
      });

      const entry = cloudinaryEntry({
        edit: true,
        type: 'images',
        value: [`${RES}/a.jpg`, `${RES}/b.jpg`],
      });

      images(entry).querySelector('button[data-name=b]').click();

      await vi.waitFor(() => expect(requests.query()).toHaveLength(1));

      expect(requests.sign()[0].public_id).toBe('b');
      expect(entry.value).toEqual([`${RES}/a.jpg`]);
    });

    it('destroys the public_id of an uploaded image with dots in its file name', async () => {
      vi.spyOn(mapp.ui.elements, 'confirm').mockResolvedValue(true);

      const upload = stubRequests();

      const entry = cloudinaryEntry({ edit: true, type: 'images' });

      selectFile(images(entry), await pngFile('site.plan.png', 8, 8));

      await vi.waitFor(() => expect(upload.query()).toHaveLength(1));

      const public_id = upload.sign()[0].public_id;

      // Only the file extension is removed from the file name.
      expect(public_id).toMatch(/^site\.plan@\d{13}$/);

      vi.restoreAllMocks();
      vi.spyOn(mapp.ui.elements, 'confirm').mockResolvedValue(true);

      const destroy = stubRequests({
        response: Response.json({ result: 'ok' }),
      });

      // Cloudinary appends the image format to the public_id of the secure_url.
      entry.value = [`${RES}/${public_id}.jpg`];

      const button = images(entry).querySelector('button.delete');

      expect(button.dataset.name).toBe(public_id);

      button.click();

      await vi.waitFor(() => expect(destroy.query()).toHaveLength(1));

      expect(destroy.sign()[0].public_id).toBe(public_id);
    });

    it('keeps the dots of a document name', () => {
      const entry = cloudinaryEntry({
        edit: true,
        type: 'documents',
        value: [`${RES}/site.plan-12-7T10:30.pdf`],
      });

      const node = documents(entry);

      expect(node.querySelector('button.delete').dataset.name).toBe(
        'site.plan-12-7T10:30',
      );
      expect(node.querySelector('a').textContent).toBe('site.plan-12-7T10:30');
    });

    it('assigns null when the last document is destroyed', async () => {
      const confirm = vi
        .spyOn(mapp.ui.elements, 'confirm')
        .mockResolvedValue(true);

      const requests = stubRequests({
        response: Response.json({ result: 'ok' }),
      });

      const entry = cloudinaryEntry({
        edit: true,
        type: 'documents',
        value: [`${RES}/report.pdf`],
      });

      documents(entry).querySelector('button.delete').click();

      await vi.waitFor(() => expect(requests.query()).toHaveLength(1));

      expect(confirm).toHaveBeenCalledWith({
        text: mapp.dictionary.remove_document_confirm,
      });

      expect(entry.value).toBeNull();
    });

    it('does not destroy the resource without confirmation', async () => {
      const confirm = vi
        .spyOn(mapp.ui.elements, 'confirm')
        .mockResolvedValue(false);

      const requests = stubRequests();

      const entry = cloudinaryEntry({
        edit: true,
        type: 'image',
        value: `${RES}/photo.jpg`,
      });

      image(entry).querySelector('button.delete').click();

      await vi.waitFor(() => expect(confirm).toHaveBeenCalled());
      await Promise.resolve();

      expect(requests.xhr).not.toHaveBeenCalled();
      expect(requests.fetch).not.toHaveBeenCalled();
      expect(entry.value).toBe(`${RES}/photo.jpg`);
    });

    it('does not destroy the resource without a signed URL', async () => {
      vi.spyOn(mapp.ui.elements, 'confirm').mockResolvedValue(true);

      const error = vi.spyOn(console, 'error').mockImplementation(() => {});

      const requests = stubRequests({ signed: new Error('not configured') });

      const entry = cloudinaryEntry({
        edit: true,
        type: 'image',
        value: `${RES}/photo.jpg`,
      });

      image(entry).querySelector('button.delete').click();

      await vi.waitFor(() => expect(error).toHaveBeenCalled());

      expect(requests.fetch).not.toHaveBeenCalled();
      expect(requests.query()).toHaveLength(0);
      expect(entry.value).toBe(`${RES}/photo.jpg`);
    });
  });
});
