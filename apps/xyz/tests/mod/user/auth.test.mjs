import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import { createMocks } from 'node-mocks-http';
import { describe, expect, it, vi } from 'vitest';

const aclFn = vi.fn();
vi.mock('@geolytix/xyz-app/mod/user/acl.js', () => ({
  default: (...args) => aclFn(...args),
  acl: (...args) => aclFn(...args),
}));

const fromACLFn = vi.fn();
vi.mock('@geolytix/xyz-app/mod/user/fromACL.js', () => ({
  default: (...args) => fromACLFn(...args),
}));

const { readFileSync, readdirSync } = await import('node:fs');
const fsMockFn = vi.fn(readFileSync);
const fsMockDirFn = vi.fn(readdirSync);
vi.mock('fs', () => ({
  readFileSync: (...args) => fsMockFn(...args),
  readdirSync: (...args) => fsMockDirFn(...args),
}));

describe('auth:', async () => {
  const { default: auth } = await import('@geolytix/xyz-app/mod/user/auth.js');

  globalThis.xyzEnv ??= {};
  globalThis.xyzEnv.FILE_RESOURCES = 'public';
  globalThis.xyzEnv.KEY_FILE = 'TEST_KEY';
  globalThis.xyzEnv.WALLET = {
    TEST_KEY: 'PRIVATEKEY',
  };

  it('req with authorization headers', async () => {
    const user = { email: 'test@geolytix.co.uk', admin: true, roles: [] };

    fromACLFn.mockImplementation(() => {
      return user;
    });

    const { req, res } = createMocks({
      headers: {
        authorization: true,
      },
    });

    const result = await auth(req, res);

    expect(result).toEqual(user);
    // A header request is not a login.
    expect(fromACLFn).toHaveBeenLastCalledWith(req, { authorization: true });
  });

  it('no secret defined', async () => {
    const user = { email: 'test@geolytix.co.uk', admin: true, roles: [] };

    const secret = 'i-am-a-secret';

    const { req, res } = createMocks({
      headers: {},
      params: {
        token: jwt.sign(JSON.stringify(user), secret),
      },
    });

    const result = await auth(req, res);

    expect(result).toEqual(null);
  });

  it('different secrets', async () => {
    const user = { email: 'test@geolytix.co.uk', admin: true, roles: [] };

    const secret = 'i-am-a-secret';

    globalThis.xyzEnv = {
      SECRET: secret,
    };

    const { req, res } = createMocks({
      headers: {},
      params: {
        token: jwt.sign(JSON.stringify(user), 'i-am-different'),
      },
    });

    const result = await auth(req, res);

    expect(result.name).toEqual('JsonWebTokenError');
  });

  it('same secrets', async () => {
    const user = { email: 'test@geolytix.co.uk', admin: true, roles: [] };

    const secret = 'i-am-a-secret';

    globalThis.xyzEnv = {
      SECRET: secret,
      TITLE: 'TEST',
    };

    const { req, res } = createMocks({
      headers: {
        host: 'http://localhost:3000',
      },
      cookies: {
        TEST: jwt.sign(JSON.stringify(user), secret),
      },
      params: {},
    });

    const result = await auth(req, res);

    // Add * role for equality check
    user.roles = ['*'];

    expect(result).toEqual(user);
  });

  it('same secrets', async () => {
    const user = { email: 'test@geolytix.co.uk', admin: true, roles: [] };

    const secret = 'i-am-a-secret';

    globalThis.xyzEnv = {
      SECRET: secret,
      TITLE: 'TEST',
    };

    const { req, res } = createMocks({
      headers: {
        host: 'http://localhost:3000',
      },
      cookies: {
        TEST: jwt.sign(JSON.stringify(user), secret),
      },
      params: {},
    });

    const result = await auth(req, res);

    // Add * role for equality check
    user.roles = ['*'];

    expect(result).toEqual(user);
  });

  describe('checkParamToken: ', async () => {
    it('user api present w/error from acl', async () => {
      const user = {
        email: 'test@geolytix.co.uk',
        admin: true,
        roles: [],
        api: true,
      };

      aclFn.mockImplementation(() => {
        return new Error("This is bad and it's happening");
      });

      const secret = 'i-am-a-secret';

      globalThis.xyzEnv = {
        SECRET: secret,
        TITLE: 'TEST',
      };

      const { req, res } = createMocks({
        headers: {
          host: 'http://localhost:3000',
        },
        params: {
          token: jwt.sign(JSON.stringify(user), secret),
        },
      });

      const result = await auth(req, res);

      expect(result instanceof Error).toBeTruthy();
    });

    it.each([
      [
        'blocked',
        { blocked: true, verified: true, approved: true },
        'Account is blocked.',
      ],
      [
        'unverified',
        { verified: false, approved: true },
        'Account is not verified or approved.',
      ],
      [
        'unapproved',
        { verified: true, approved: false },
        'Account is not verified or approved.',
      ],
    ])(
      'refuses the API key while the account is %s',
      async (_, account, message) => {
        const user = {
          email: 'test@geolytix.co.uk',
          roles: [],
          api: true,
        };

        const secret = 'i-am-a-secret';

        const token = jwt.sign(JSON.stringify(user), secret);

        // The stored key matches, so only the account state can refuse it.
        aclFn.mockImplementation(() => [{ api: token, ...account }]);

        globalThis.xyzEnv = {
          SECRET: secret,
          SECRET_ALGORITHM: 'HS256',
          TITLE: 'TEST',
        };

        const { req, res } = createMocks({
          headers: {
            host: 'http://localhost:3000',
          },
          params: { token },
        });

        const result = await auth(req, res);

        expect(result).toBeInstanceOf(Error);
        expect(result.message).toEqual(message);
        expect(res.getHeader('Set-Cookie')).toBeUndefined();
      },
    );

    describe('an API key user from the cookie', async () => {
      const secret = 'i-am-a-secret';

      const key = jwt.sign(
        { email: 'test@geolytix.co.uk', roles: [], api: true },
        secret,
      );

      const active = { api: key, verified: true, approved: true };

      function setEnv() {
        globalThis.xyzEnv = {
          SECRET: secret,
          SECRET_ALGORITHM: 'HS256',
          JWT_TYPE: 'session',
          JWT_ISSUER: 'xyz',
          JWT_AUDIENCE: 'xyz',
          COOKIE_TTL: 36000,
          TITLE: 'TEST',
        };
      }

      // The cookie which a request with the key as param is given.
      // The cookie is issued while the tests are collected, so the env is restored for the tests before.
      async function issueKeyCookie() {
        const env = globalThis.xyzEnv;
        aclFn.mockImplementation(() => [active]);
        setEnv();

        const { req, res } = createMocks({
          headers: { host: 'http://localhost:3000' },
          params: { token: key },
        });

        await auth(req, res);

        globalThis.xyzEnv = env;
        aclFn.mockReset();

        return res.getHeader('Set-Cookie').match(/^TEST=([^;]+)/)[1];
      }

      const keyCookie = await issueKeyCookie();

      function cookieRequest(cookie) {
        aclFn.mockClear();
        setEnv();

        return createMocks({
          headers: { host: 'http://localhost:3000' },
          cookies: { TEST: cookie },
          params: {},
        });
      }

      it('the issued cookie expires and is bound to the key', () => {
        const payload = jwt.decode(keyCookie);
        const now = Math.floor(Date.now() / 1000);

        expect(payload.from_token).toBe(true);
        expect(payload.api_key).toEqual(
          crypto.createHash('sha256').update(key).digest('base64url'),
        );
        expect(payload.exp - payload.iat).toEqual(36000);
        expect(Math.abs(payload.iat - now)).toBeLessThan(5);
      });

      it.each([
        ['the key', key],
        ['a key cookie', keyCookie],
      ])('passes with %s while the account is active', async (_, cookie) => {
        aclFn.mockImplementation(() => [active]);

        const { req, res } = cookieRequest(cookie);

        const result = await auth(req, res);

        expect(result).not.toBeInstanceOf(Error);
        expect(result.email).toEqual('test@geolytix.co.uk');
        expect(aclFn).toHaveBeenCalled();
      });

      it.each([
        ['the key', key],
        ['a key cookie', keyCookie],
      ])(
        'is refused with %s while the account is blocked',
        async (_, cookie) => {
          aclFn.mockImplementation(() => [{ ...active, blocked: true }]);

          const { req, res } = cookieRequest(cookie);

          const result = await auth(req, res);

          expect(result).toBeInstanceOf(Error);
          expect(result.message).toEqual('Account is blocked.');
        },
      );

      it.each([
        ['the key', key],
        ['a key cookie', keyCookie],
      ])('is refused with %s after the key was revoked', async (_, cookie) => {
        aclFn.mockImplementation(() => [{ ...active, api: null }]);

        const { req, res } = cookieRequest(cookie);

        const result = await auth(req, res);

        expect(result).toBeInstanceOf(Error);
        expect(result.message).toEqual('API Key mismatch.');
      });

      it('is refused with a key cookie after the stored key changed', async () => {
        aclFn.mockImplementation(() => [{ ...active, api: 'another-key' }]);

        const { req, res } = cookieRequest(keyCookie);

        const result = await auth(req, res);

        expect(result).toBeInstanceOf(Error);
        expect(result.message).toEqual('API Key mismatch.');
      });

      it('is refused with a key cookie which is not bound to a key', async () => {
        aclFn.mockImplementation(() => [active]);

        // A cookie issued before the cookie was bound to the key.
        const unbound = jwt.sign(
          {
            email: 'test@geolytix.co.uk',
            roles: [],
            api: true,
            from_token: true,
          },
          secret,
        );

        const { req, res } = cookieRequest(unbound);

        const result = await auth(req, res);

        expect(result).toBeInstanceOf(Error);
        expect(result.message).toEqual('API Key mismatch.');
      });

      it('is refused with the key after the stored key changed', async () => {
        aclFn.mockImplementation(() => [{ ...active, api: 'another-key' }]);

        const { req, res } = cookieRequest(key);

        const result = await auth(req, res);

        expect(result).toBeInstanceOf(Error);
        expect(result.message).toEqual('API Key mismatch.');
      });
    });

    it('api token mismatch', async () => {
      const user = {
        email: 'test@geolytix.co.uk',
        admin: true,
        roles: [],
        api: true,
      };

      const secret = 'i-am-a-secret';

      const token = jwt.sign(JSON.stringify(user), secret);
      user.api = token;

      const { req, res } = createMocks({
        headers: {
          host: 'http://localhost:3000',
        },
        params: {
          token: token,
        },
      });

      globalThis.xyzEnv = {
        SECRET: secret,
        TITLE: 'TEST',
      };

      aclFn.mockImplementation(() => {
        user.api = jwt.sign(JSON.stringify(user), secret);
        return [{ ...user, verified: true, approved: true }];
      });

      const result = await auth(req, res);

      expect(result instanceof Error).toBeTruthy();
      expect(result.message).toEqual('API Key mismatch.');
    });

    it('api token correct', async () => {
      const user = {
        email: 'test@geolytix.co.uk',
        admin: true,
        roles: [],
        api: true,
      };

      const secret = 'i-am-a-secret';

      const token = jwt.sign(JSON.stringify(user), secret);
      user.api = token;

      const { req, res } = createMocks({
        headers: {
          host: 'http://localhost:3000',
        },
        params: {
          token: token,
        },
      });

      globalThis.xyzEnv = {
        SECRET: secret,
        SECRET_ALGORITHM: 'HS256',
        JWT_TYPE: 'session',
        JWT_ISSUER: 'xyz',
        JWT_AUDIENCE: 'xyz',
        COOKIE_TTL: 36000,
        TITLE: 'TEST',
      };

      aclFn.mockImplementation(() => {
        return [{ ...user, verified: true, approved: true }];
      });

      const result = await auth(req, res);

      expect(result.email).toEqual('test@geolytix.co.uk');
    });

    it('the re-issued browser cookie carries the session claims', async () => {
      const user = {
        email: 'test@geolytix.co.uk',
        admin: true,
        roles: [],
        api: true,
      };

      const secret = 'i-am-a-secret';

      const token = jwt.sign(JSON.stringify(user), secret);
      user.api = token;

      const { req, res } = createMocks({
        headers: {
          host: 'http://localhost:3000',
        },
        params: {
          token: token,
        },
      });

      globalThis.xyzEnv = {
        SECRET: secret,
        SECRET_ALGORITHM: 'HS256',
        JWT_TYPE: 'session',
        JWT_ISSUER: 'xyz',
        JWT_AUDIENCE: 'xyz',
        COOKIE_TTL: 36000,
        TITLE: 'TEST',
      };

      aclFn.mockImplementation(() => {
        return [{ ...user, verified: true, approved: true }];
      });

      await auth(req, res);

      const header = res.getHeader('Set-Cookie');
      const cookieToken = header.match(/^TEST=([^;]+)/)[1];

      expect(jwt.decode(cookieToken)).toMatchObject({
        typ: 'session',
        iss: 'xyz',
        aud: ['xyz'],
      });
    });
  });

  describe('checkSession:', async () => {
    it('no user session', async () => {
      const user = {
        email: 'test@geolytix.co.uk',
        admin: true,
        roles: [],
      };

      const secret = 'i-am-a-secret';

      const token = jwt.sign(JSON.stringify(user), secret);

      globalThis.xyzEnv = {
        SECRET: secret,
        TITLE: 'TEST',
        USER_SESSION: true,
      };

      const { req, res } = createMocks({
        headers: {
          host: 'http://localhost:3000',
        },
        cookies: {
          TEST: token,
        },
        params: {},
      });

      aclFn.mockImplementation(() => {
        return [{ ...user, verified: true, approved: true }];
      });

      const result = await auth(req, res);

      expect(result instanceof Error).toBeTruthy();
      expect(result.message).toEqual('No user.session provided.');
    });

    it('user with a session', async () => {
      const user = {
        email: 'test@geolytix.co.uk',
        admin: true,
        roles: [],
        session: crypto.randomUUID(),
      };

      const secret = 'i-am-a-secret';

      const token = jwt.sign(JSON.stringify(user), secret);

      globalThis.xyzEnv = {
        SECRET: secret,
        TITLE: 'TEST',
        USER_SESSION: true,
      };

      const { req, res } = createMocks({
        headers: {
          host: 'http://localhost:3000',
        },
        cookies: {
          TEST: token,
        },
        params: {},
      });

      aclFn.mockImplementation(() => {
        return [{ ...user, verified: true, approved: true }];
      });

      const result = await auth(req, res);

      expect(result.session).toEqual(user.session);
    });

    it('a token with the stored session passes as param and as the re-issued cookie', async () => {
      const session = crypto.randomUUID();

      // A token from /api/user/token for a header request carries the stored session.
      const user = {
        email: 'header@geolytix.co.uk',
        roles: [],
        session,
      };

      const secret = 'i-am-a-secret';

      const token = jwt.sign(JSON.stringify(user), secret);

      globalThis.xyzEnv = {
        SECRET: secret,
        SECRET_ALGORITHM: 'HS256',
        JWT_TYPE: 'session',
        JWT_ISSUER: 'xyz',
        JWT_AUDIENCE: 'xyz',
        COOKIE_TTL: 36000,
        TITLE: 'TEST',
        USER_SESSION: true,
      };

      aclFn.mockImplementation(() => {
        return [{ session }];
      });

      const first = createMocks({
        headers: {
          host: 'http://localhost:3000',
        },
        params: { token },
      });

      const paramResult = await auth(first.req, first.res);

      expect(paramResult instanceof Error).toBeFalsy();

      const cookie = first.res
        .getHeader('Set-Cookie')
        .match(/^TEST=([^;]+)/)[1];

      const second = createMocks({
        headers: {
          host: 'http://localhost:3000',
        },
        cookies: { TEST: cookie },
        params: {},
      });

      const cookieResult = await auth(second.req, second.res);

      expect(cookieResult instanceof Error).toBeFalsy();
      expect(cookieResult.session).toEqual(session);
    });

    it('user removed from the ACL', async () => {
      const user = {
        email: 'removed@geolytix.co.uk',
        roles: [],
        session: crypto.randomUUID(),
      };

      const secret = 'i-am-a-secret';

      const token = jwt.sign(JSON.stringify(user), secret);

      globalThis.xyzEnv = {
        SECRET: secret,
        TITLE: 'TEST',
        USER_SESSION: true,
      };

      const { req, res } = createMocks({
        headers: {
          host: 'http://localhost:3000',
        },
        cookies: {
          TEST: token,
        },
        params: {},
      });

      aclFn.mockImplementation(() => {
        return [];
      });

      const result = await auth(req, res);

      expect(result instanceof Error).toBeTruthy();
      expect(result.message).toEqual('User not found.');
    });
  });
});
