import { createHash, randomUUID } from 'node:crypto';
import process from 'node:process';
import { createMocks } from 'node-mocks-http';
import { afterAll, afterEach, describe, expect, it, vi } from 'vitest';

const { default: cloudinary } = await import(
  '@geolytix/xyz-app/mod/sign/cloudinary.js'
);

// The live tests request the Cloudinary API with the CLOUDINARY_URL from the environment. CI does not provide the variable, so the tests only run locally, see TESTING.md.
const LIVE_CLOUDINARY_URL = process.env.CLOUDINARY_URL;

const API_KEY = '123456789012345';
const API_SECRET = 'abcdefghijklmnopqrstuvwxyz0';
const CLOUD_NAME = 'xyz-test';
const TIMESTAMP = 1700000000000;

/**
Signs a request with the cloudinary signer and returns the signed URL.
*/
async function sign(params) {
  const { req, res } = createMocks({ params });

  return cloudinary(req, res);
}

function sha256(str) {
  return createHash('sha256').update(str).digest('hex');
}

describe('cloudinary:', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('no cloudinary url configured', async () => {
    globalThis.xyzEnv = {};

    const cloudinaryError = await cloudinary();

    expect(cloudinaryError).toBeInstanceOf(Error);
    expect(cloudinaryError.message).toEqual(
      'CLOUDINARY_URL not provided in xyzEnv',
    );
  });

  it('no folder provided', async () => {
    globalThis.xyzEnv = {
      CLOUDINARY_URL: `cloudinary://${API_KEY}:${API_SECRET}@${CLOUD_NAME}`,
    };

    const cloudinaryError = await sign({ public_id: 'photo' });

    expect(cloudinaryError).toBeInstanceOf(Error);
    expect(cloudinaryError.message).toEqual(
      'A folder request param is required for the cloudinary signer.',
    );
  });

  it('no public_id provided', async () => {
    globalThis.xyzEnv = {
      CLOUDINARY_URL: `cloudinary://${API_KEY}:${API_SECRET}@${CLOUD_NAME}`,
    };

    const cloudinaryError = await sign({ folder: 'test' });

    expect(cloudinaryError).toBeInstanceOf(Error);
    expect(cloudinaryError.message).toEqual(
      'A public_id request param is required for the cloudinary signer.',
    );
  });

  describe('signed URL', () => {
    function signedURL(params) {
      vi.useFakeTimers({ now: TIMESTAMP, toFake: ['Date'] });

      globalThis.xyzEnv = {
        CLOUDINARY_URL: `cloudinary://${API_KEY}:${API_SECRET}@${CLOUD_NAME}`,
      };

      return sign(params).then((url) => new URL(url));
    }

    it('signs an upload request', async () => {
      const url = await signedURL({ folder: 'test', public_id: 'photo' });

      expect(url.origin).toEqual('https://api.cloudinary.com');
      expect(url.pathname).toEqual(`/v1_1/${CLOUD_NAME}/upload`);

      // The params are signed in alphabetical order with the api_secret appended.
      const signature = sha256(
        `folder=test/&public_id=photo&timestamp=${TIMESTAMP}${API_SECRET}`,
      );

      expect([...url.searchParams]).toEqual([
        ['folder', 'test/'],
        ['public_id', 'photo'],
        ['timestamp', String(TIMESTAMP)],
        ['signature', signature],
        ['api_key', API_KEY],
      ]);
    });

    it('signs a destroy request for the public_id in the folder', async () => {
      const url = await signedURL({
        destroy: true,
        folder: 'test',
        public_id: 'photo',
      });

      expect(url.pathname).toEqual(`/v1_1/${CLOUD_NAME}/image/destroy`);

      const signature = sha256(
        `public_id=test/photo&timestamp=${TIMESTAMP}${API_SECRET}`,
      );

      expect([...url.searchParams]).toEqual([
        ['public_id', 'test/photo'],
        ['timestamp', String(TIMESTAMP)],
        ['signature', signature],
        ['api_key', API_KEY],
      ]);
    });

    it('signs the raw values and encodes them in the URL', async () => {
      // A file name with characters which split, change or end a query string.
      const public_id = 'Q&A a+b #1';

      const signature = sha256(
        `folder=test/&public_id=${public_id}&timestamp=${TIMESTAMP}${API_SECRET}`,
      );

      const upload = await signedURL({ folder: 'test', public_id });

      expect(upload.hash).toEqual('');

      expect([...upload.searchParams]).toEqual([
        ['folder', 'test/'],
        ['public_id', public_id],
        ['timestamp', String(TIMESTAMP)],
        ['signature', signature],
        ['api_key', API_KEY],
      ]);

      // A + would be read as a space, so the value must be percent encoded.
      expect(upload.search).toContain('public_id=Q%26A%20a%2Bb%20%231&');

      const destroy = await signedURL({
        destroy: true,
        folder: 'test',
        public_id,
      });

      expect(destroy.searchParams.get('public_id')).toEqual(
        `test/${public_id}`,
      );
      expect(destroy.searchParams.get('signature')).toEqual(
        sha256(
          `public_id=test/${public_id}&timestamp=${TIMESTAMP}${API_SECRET}`,
        ),
      );
    });

    it('does not expose the api_secret in the signed URL', async () => {
      const upload = await signedURL({ folder: 'test', public_id: 'photo' });

      expect(upload.href).not.toContain(API_SECRET);

      const destroy = await signedURL({
        destroy: true,
        folder: 'test',
        public_id: 'photo',
      });

      expect(destroy.href).not.toContain(API_SECRET);
    });

    it('signs another signature for another timestamp', async () => {
      const first = await signedURL({ folder: 'test', public_id: 'photo' });

      vi.setSystemTime(TIMESTAMP + 1000);

      const second = await sign({ folder: 'test', public_id: 'photo' });

      expect(new URL(second).searchParams.get('signature')).not.toEqual(
        first.searchParams.get('signature'),
      );
    });
  });

  describe.skipIf(!LIVE_CLOUDINARY_URL)('Cloudinary API', () => {
    // A 1x1 pixel PNG.
    const PNG =
      'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==';

    const folder = 'xyz_tests';
    // A file name with characters which are reserved in a query string must upload and destroy. Cloudinary does not allow ? & # \ % < > in a public_id, so the URL encoding of & and # is only checked by the exact signature tests.
    const public_id = `signer-${randomUUID()} a+b c`;

    let uploaded = false;

    function liveSign(params) {
      globalThis.xyzEnv = { CLOUDINARY_URL: LIVE_CLOUDINARY_URL };

      return sign(params);
    }

    async function post(url, file) {
      const body = new FormData();

      if (file) body.append('file', file);

      return fetch(url, { body, method: 'post' });
    }

    afterAll(async () => {
      // Destroy the resource if the destroy test did not run or failed.
      if (!uploaded) return;

      await post(await liveSign({ destroy: true, folder, public_id }));
    });

    it('uploads a resource with the signed URL', async () => {
      const response = await post(await liveSign({ folder, public_id }), PNG);

      expect(response.status, await response.clone().text()).toEqual(200);

      uploaded = true;

      const json = await response.json();

      expect(json.public_id).toEqual(`${folder}/${public_id}`);
      expect(json.resource_type).toEqual('image');
      expect(json.secure_url).toMatch(/^https:\/\/res\.cloudinary\.com\//);
    });

    it('destroys the resource with the signed URL', async () => {
      expect(uploaded).toBe(true);

      const response = await post(
        await liveSign({ destroy: true, folder, public_id }),
      );

      expect(response.status, await response.clone().text()).toEqual(200);
      expect(await response.json()).toEqual({ result: 'ok' });

      uploaded = false;
    });

    it('rejects a request with an invalid signature', async () => {
      const url = new URL(await liveSign({ folder, public_id }));

      url.searchParams.set('signature', sha256('not the signed string'));

      const response = await post(url, PNG);

      // The API key must be valid, so the request is rejected for the signature and not for an unknown key.
      const text = await response.text();

      expect(response.status, text).toEqual(401);
      expect(text).toMatch(/Invalid Signature/i);
    });
  });
});
