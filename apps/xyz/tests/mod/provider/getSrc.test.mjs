import { MockAgent, setGlobalDispatcher } from 'undici';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mockAgent = new MockAgent();
setGlobalDispatcher(mockAgent);

const mockFileFn = vi.fn();
const mockCloudFrontFn = vi.fn();

vi.mock('../../../mod/sign/file.js', () => ({
  default: vi.fn(),
  file_signer: vi.fn(),
}));

vi.mock('../../../mod/provider/file.js', () => ({
  default: (...args) => mockFileFn(...args),
}));

vi.mock('../../../mod/provider/cloudfront.js', () => ({
  default: (...args) => mockCloudFrontFn(...args),
}));

const { getSrc, clearSrcMap, cacheSources, hasProvider } = await import(
  '../../../mod/provider/getSrc.js'
);

beforeEach(async () => {
  clearSrcMap();
  mockFileFn.mockReset();
  mockCloudFrontFn.mockReset();
});

describe('getSrc: providers', () => {
  it('https', async () => {
    const resBody = JSON.stringify(
      '{ "templates": {}, "locale": { "layers": {}, }, }',
    );

    const mockPool = mockAgent.get(new RegExp('https://geolytix.com/*'));

    mockPool.intercept({ path: '/config/workspace.json' }).reply(200, resBody);

    const url = 'https://geolytix.com/config/workspace.json';

    const results = await getSrc(url);

    expect(results).toEqual(
      '{ "templates": {}, "locale": { "layers": {}, }, }',
    );
  });

  it('file', async () => {
    const filePath = 'file:../../workspaces/workspace.json';

    const fileBody = JSON.stringify(
      '{ "templates": {}, "locale": { "layers": {}, }, }',
    );

    mockFileFn.mockImplementationOnce(() => {
      return JSON.parse(fileBody);
    });

    const results = await getSrc(filePath);

    expect(results).toEqual(
      '{ "templates": {}, "locale": { "layers": {}, }, }',
    );
  });

  it('cloudfront', async () => {
    globalThis.xyzEnv = {
      KEY_CLOUDFRONT: 'CLOUDFRONTKEY',
    };

    const cloudFrontURL =
      'cloudfront:aws.cloudfront.example/workspaces/workspace.json';

    const fileBody = JSON.stringify(
      '{ "templates": {}, "locale": { "layers": {}, }, }',
    );

    mockCloudFrontFn.mockImplementationOnce(() => {
      return JSON.parse(fileBody);
    });

    const results = await getSrc(cloudFrontURL);

    expect(results).toEqual(
      '{ "templates": {}, "locale": { "layers": {}, }, }',
    );
  });

  it('returns an error for an unknown provider', async () => {
    const response = await getSrc('foo:bar.json');

    expect(response).toBeInstanceOf(Error);
    expect(response.message).toBe('No provider found for src: foo:bar.json');
  });

  it('returns an error without a src string', async () => {
    const response = await getSrc({});

    expect(response).toBeInstanceOf(Error);
  });

  it('tests whether a provider exists for a src', async () => {
    expect(await getSrc({ src: 'file:./workspace.json' })).toBeInstanceOf(
      Error,
    );
    expect(await getSrc({ src: 'foo:bar.json' })).toBeInstanceOf(Error);
    expect(await getSrc({ src: 'plain text value' })).toBeInstanceOf(Error);
  });
});

describe('getSrc: hasProvider', () => {
  it('checks whether a provider exists for the src prefix', () => {
    expect(hasProvider('file:./template.html')).toBe(true);
    expect(hasProvider('https://geolytix.com/template.html')).toBe(true);
    expect(hasProvider('cloudfront:aws.example/template.html')).toBe(true);
    expect(hasProvider('foo:bar.json')).toBe(false);
    expect(hasProvider('Hello: ${name}')).toBe(false);
    expect(hasProvider('plain text value')).toBe(false);
    expect(hasProvider(undefined)).toBe(false);
  });

  it('resolves an environment variable provider prefix', () => {
    globalThis.xyzEnv = { SRC_TEMPLATES: 'file:./templates' };

    expect(hasProvider('${TEMPLATES}/mail.html')).toBe(true);
  });
});

describe('getSrc: source map', () => {
  it('shares one promise between concurrent source requests', async () => {
    const src = 'file:./shared.json';

    mockFileFn.mockImplementation(async () => {
      await new Promise((resolve) => setTimeout(resolve, 5));
      return { nested: { value: true } };
    });

    const [first, second] = await Promise.all([getSrc(src), getSrc(src)]);

    first.nested.value = false;

    expect(second).toEqual({ nested: { value: true } });
    expect(mockFileFn).toHaveBeenCalledTimes(1);
  });

  it('resolves environment variables once and aliases the unresolved src', async () => {
    const originalSrcDir = xyzEnv.SRC_DIR;

    xyzEnv.SRC_DIR = './resolved';
    mockFileFn.mockImplementation(async () => 'source');

    try {
      const first = await getSrc('file:${DIR}/shared.json');
      const second = await getSrc('file:./resolved/shared.json');
      const third = await getSrc('file:${DIR}/shared.json');

      expect(first).toBe('source');
      expect(second).toBe('source');
      expect(third).toBe('source');
      expect(mockFileFn).toHaveBeenCalledTimes(1);
      expect(mockFileFn).toHaveBeenCalledWith('./resolved/shared.json');
    } finally {
      xyzEnv.SRC_DIR = originalSrcDir;
    }
  });

  it('returns the provider error response', async () => {
    mockFileFn.mockImplementation(async () => {
      throw new Error('provider failed');
    });

    const response = await getSrc('file:./failing.json');

    expect(response).toBeInstanceOf(Error);
    expect(response.message).toBe('provider failed');
  });

  it('returns an error for an undefined source response', async () => {
    mockFileFn.mockImplementation(async () => undefined);

    const response = await getSrc('file:./undefined.json');

    expect(response).toBeInstanceOf(Error);
    expect(response.message).toBe('Unable to load src: file:./undefined.json');
  });

  it('flushes the source map with the clear param', async () => {
    mockFileFn.mockImplementation(async () => 'source');

    await getSrc('file:./flushed.json');
    clearSrcMap();
    await getSrc('file:./flushed.json');

    expect(mockFileFn).toHaveBeenCalledTimes(2);
  });
});

describe('getSrc: cache workspace sources', () => {
  it('discovers nested and duplicate sources', async () => {
    const workspace = {
      templates: {
        first: { src: 'file:./first.json' },
        duplicate: { src: 'file:./first.json' },
      },
    };

    mockFileFn.mockImplementation(async (ref) => {
      if (ref === './first.json') {
        return { nested: { src: 'file:./second.json' } };
      }

      return { loaded: true };
    });

    const errors = await cacheSources(workspace);

    expect(errors.length).toBe(0);
    expect(mockFileFn).toHaveBeenCalledTimes(2);

    // The workspace src references are not rewritten without a directory param.
    expect(workspace.templates.first.src).toBe('file:./first.json');
  });

  it('does not read the source of srcLoaded objects', async () => {
    const workspace = {
      templates: {
        loaded: {
          src: 'file:./loaded.json',
          srcLoaded: true,
          template: 'assembled content',
        },
        pending: { src: 'file:./pending.json' },
      },
    };

    mockFileFn.mockImplementation(async () => ({ loaded: true }));

    const errors = await cacheSources(workspace);

    expect(errors.length).toBe(0);
    expect(mockFileFn).toHaveBeenCalledTimes(1);
    expect(mockFileFn).toHaveBeenCalledWith('./pending.json');
  });

  it('resolves circular source references without fetching twice', async () => {
    const workspace = {
      template: {
        src: 'file:./circular-first.json',
      },
    };

    mockFileFn.mockImplementation(async (ref) => {
      if (ref === './circular-first.json') {
        return {
          nested: {
            src: 'file:./circular-second.json',
          },
        };
      }

      return {
        nested: {
          src: 'file:./circular-first.json',
        },
      };
    });

    const errors = await cacheSources(workspace);

    expect(errors.length).toBe(0);
    expect(mockFileFn).toHaveBeenCalledTimes(2);
  });

  it('resolves environment variables in workspace sources', async () => {
    const originalSrcDir = xyzEnv.SRC_DIR;

    xyzEnv.SRC_DIR = './resolved';

    const workspace = {
      templates: {
        env: { src: 'file:${DIR}/env.json' },
      },
    };

    mockFileFn.mockImplementation(async () => ({ loaded: true }));

    try {
      const errors = await cacheSources(workspace);

      expect(errors).toEqual([]);
      expect(mockFileFn).toHaveBeenCalledWith('./resolved/env.json');
    } finally {
      xyzEnv.SRC_DIR = originalSrcDir;
    }
  });

  it('resolves an environment variable provider prefix in workspace sources', async () => {
    const originalSrcAssets = xyzEnv.SRC_ASSETS;

    xyzEnv.SRC_ASSETS = 'file:./resolved';

    const workspace = {
      templates: {
        env: { src: '${ASSETS}/env.json' },
      },
    };

    mockFileFn.mockImplementation(async () => ({ loaded: true }));

    try {
      const errors = await cacheSources(workspace);

      expect(errors).toEqual([]);
      expect(mockFileFn).toHaveBeenCalledWith('./resolved/env.json');
    } finally {
      xyzEnv.SRC_ASSETS = originalSrcAssets;
    }
  });

  it('returns an error joining failed sources', async () => {
    const workspace = {
      templates: {
        failing: { src: 'file:./failing.json' },
      },
    };

    mockFileFn.mockImplementation(async () => {
      throw new Error('provider failed');
    });

    const errors = await cacheSources(workspace);

    expect(errors.length).toBe(1);
    expect(errors[0]).toBe('file:./failing.json: provider failed');
  });
});

describe('getSrc: provider concurrency', () => {
  /**
  Holds file provider requests until the test resolves or rejects them.
  @returns {Map} Pending requests keyed by file path.
  */
  function holdFileRequests() {
    const pending = new Map();

    mockFileFn.mockImplementation(
      (path) =>
        new Promise((resolve, reject) => {
          pending.set(path, { resolve, reject });
        }),
    );

    return pending;
  }

  async function withConcurrency(value, fn) {
    const original = xyzEnv.PROVIDER_CONCURRENCY;
    xyzEnv.PROVIDER_CONCURRENCY = value;
    try {
      await fn();
    } finally {
      xyzEnv.PROVIDER_CONCURRENCY = original;
    }
  }

  it('limits concurrent provider requests to the PROVIDER_CONCURRENCY', async () => {
    await withConcurrency('2', async () => {
      const pending = holdFileRequests();

      const paths = ['a.json', 'b.json', 'c.json', 'd.json'];
      const responses = Promise.all(
        paths.map((path) => getSrc(`file:${path}`)),
      );

      await vi.waitFor(() => expect(pending.size).toBe(2));

      // Requests start in the order they were made once a slot is released.
      expect([...pending.keys()]).toEqual(['a.json', 'b.json']);

      pending.get('a.json').resolve({ key: 'a' });

      await vi.waitFor(() => expect(pending.size).toBe(3));
      expect(pending.has('c.json')).toBe(true);

      pending.get('b.json').resolve({ key: 'b' });
      await vi.waitFor(() => expect(pending.size).toBe(4));

      pending.get('c.json').resolve({ key: 'c' });
      pending.get('d.json').resolve({ key: 'd' });

      expect(await responses).toEqual([
        { key: 'a' },
        { key: 'b' },
        { key: 'c' },
        { key: 'd' },
      ]);
    });
  });

  it('releases the slot of a failed provider request', async () => {
    await withConcurrency('1', async () => {
      const pending = holdFileRequests();

      const failing = getSrc('file:failing.json');
      const next = getSrc('file:next.json');

      await vi.waitFor(() => expect(pending.size).toBe(1));

      pending.get('failing.json').reject(new Error('provider failed'));

      await vi.waitFor(() => expect(pending.size).toBe(2));

      pending.get('next.json').resolve({ key: 'next' });

      expect((await failing).message).toBe('provider failed');
      expect(await next).toEqual({ key: 'next' });
    });
  });

  it('limits the cacheSources breadth requests', async () => {
    await withConcurrency('2', async () => {
      const pending = holdFileRequests();

      const workspace = {
        templates: {
          a: { src: 'file:a.json' },
          b: { src: 'file:b.json' },
          c: { src: 'file:c.json' },
        },
      };

      const errors = cacheSources(workspace);

      await vi.waitFor(() => expect(pending.size).toBe(2));

      pending.get('a.json').resolve({});
      await vi.waitFor(() => expect(pending.size).toBe(3));

      pending.get('b.json').resolve({});
      pending.get('c.json').resolve({});

      expect(await errors).toEqual([]);
    });
  });

  it.each([['0'], ['-1'], ['foo'], ['2.5'], ['2junk']])(
    'uses the default for an invalid PROVIDER_CONCURRENCY: %s',
    async (value) => {
      await withConcurrency(value, async () => {
        const pending = holdFileRequests();

        const paths = Array.from({ length: 14 }, (_, i) => `${i}.json`);
        const responses = Promise.all(
          paths.map((path) => getSrc(`file:${path}`)),
        );

        // The default allows 12 concurrent provider requests.
        await vi.waitFor(() => expect(pending.size).toBe(12));

        for (const path of paths.slice(0, 12)) pending.get(path).resolve({});
        await vi.waitFor(() => expect(pending.size).toBe(14));
        for (const path of paths.slice(12)) pending.get(path).resolve({});

        await responses;
      });
    },
  );
});

describe('getSrc: provider timeout', () => {
  async function withEnv(vars, fn) {
    const original = { ...xyzEnv };
    Object.assign(xyzEnv, vars);
    try {
      await fn();
    } finally {
      globalThis.xyzEnv = original;
    }
  }

  it('aborts a stalled https request and releases its slot', async () => {
    await withEnv(
      { PROVIDER_CONCURRENCY: '1', PROVIDER_TIMEOUT: '50' },
      async () => {
        const mockPool = mockAgent.get('https://stalled.example');

        // The host accepts the request but answers long after the timeout.
        mockPool
          .intercept({ path: '/template.json' })
          .reply(200, { key: 'late' })
          .delay(10000);

        mockPool.intercept({ path: '/next.json' }).reply(200, { key: 'next' });

        const consoleError = vi
          .spyOn(console, 'error')
          .mockImplementation(() => {});

        const stalled = getSrc('https://stalled.example/template.json');
        const next = getSrc('https://stalled.example/next.json');

        const stalledResponse = await stalled;

        expect(stalledResponse instanceof Error).toBe(true);
        expect(stalledResponse.name).toBe('TimeoutError');
        expect(await next).toEqual({ key: 'next' });

        consoleError.mockRestore();
      },
    );
  });

  it('passes the abort signal to the cloudfront provider', async () => {
    await withEnv({ KEY_CLOUDFRONT: 'CLOUDFRONTKEY' }, async () => {
      mockCloudFrontFn.mockImplementationOnce(() => ({ key: 'cloudfront' }));

      await getSrc('cloudfront:aws.example/template.json');

      const [url, options] = mockCloudFrontFn.mock.lastCall;

      expect(url).toBe('aws.example/template.json');
      expect(options.signal).toBeInstanceOf(AbortSignal);
    });
  });

  it.each([
    [undefined, 30000],
    ['250', 250],
    ['0', 30000],
    ['-1', 30000],
    ['foo', 30000],
    ['2.5', 30000],
  ])('PROVIDER_TIMEOUT %s times out after %i ms', async (value, expected) => {
    await withEnv({ PROVIDER_TIMEOUT: value }, async () => {
      const timeout = vi.spyOn(AbortSignal, 'timeout');

      mockFileFn.mockImplementationOnce(() => ({}));

      await getSrc('file:timeout.json');

      expect(timeout).toHaveBeenLastCalledWith(expected);
      timeout.mockRestore();
    });
  });
});
