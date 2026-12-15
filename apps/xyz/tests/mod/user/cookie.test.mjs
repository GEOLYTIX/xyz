import jwt from 'jsonwebtoken';
import { createMocks } from 'node-mocks-http';
import { describe, expect, it, vi } from 'vitest';

const aclFn = vi.fn();
vi.mock('@geolytix/xyz-app/mod/user/acl.js', () => ({
  default: (...args) => aclFn(...args),
}));

globalThis.xyzEnv = {
  TITLE: 'TEST',
  COOKIE_TTL: 36000,
  TRANSPORT_EMAIL: 'xyz@gmail.com',
  TRANSPORT_PASSWORD: 'IAMANEMAILPASSWORD',
  SECRET_ALGORITHM: 'HS256',
  JWT_TYPE: 'session',
  JWT_ISSUER: 'xyz',
  JWT_AUDIENCE: 'xyz',
};

describe('cookie:', async () => {
  const { default: cookie } = await import(
    '@geolytix/xyz-app/mod/user/cookie.js'
  );
  it('no cookie', async () => {
    const { req, res } = createMocks({
      cookies: {},
      params: {},
    });

    await cookie(req, res);

    expect(res._getData()).toEqual('false');
  });

  it('destroy cookie', async () => {
    const expHeader = {
      'set-cookie': 'TEST=null; Max-Age=0; undefined',
    };

    const user = {
      email: 'test@geolytix.co.uk',
      roles: [],
      admin: false,
    };

    const secret = crypto.randomUUID();

    globalThis.xyzEnv.SECRET = secret;

    const { req, res } = createMocks({
      cookies: {
        TEST: jwt.sign(user, secret),
      },
      params: {
        destroy: true,
      },
    });

    await cookie(req, res);

    const message = res._getData();
    const headers = res.getHeaders();

    expect(message).toEqual('This too shall pass');
    expect(headers).toEqual(expHeader);
  });

  it('set cookie', async () => {
    const user = {
      email: 'test@geolytix.co.uk',
      roles: [],
      admin: false,
    };

    const expUser = {
      email: 'test@geolytix.co.uk',
      roles: [],
      admin: false,
      title: 'TEST',
    };

    const secret = crypto.randomUUID();

    globalThis.xyzEnv.SECRET = secret;

    const { req, res } = createMocks({
      headers: {
        host: 'http://localhost:3000',
      },
      cookies: {
        TEST: jwt.sign(user, secret),
      },
      params: {},
    });

    aclFn.mockImplementation(() => {
      return [user];
    });

    await cookie(req, res);

    const header = res.getHeader('set-cookie');
    const resUser = res._getData();
    const token = header.match(/^TEST=([^;]+)/)[1];

    expect(header !== null).toBeTruthy();
    expect(resUser).toEqual(expUser);
    expect(jwt.decode(token)).toMatchObject({
      typ: 'session',
      iss: 'xyz',
      aud: ['xyz'],
    });
  });

  it('acl error', async () => {
    const user = {
      email: 'test@geolytix.co.uk',
      roles: [],
      admin: false,
    };

    const expUser = {
      email: 'test@geolytix.co.uk',
      roles: [],
      admin: false,
      title: 'TEST',
    };

    const secret = crypto.randomUUID();

    globalThis.xyzEnv.SECRET = secret;

    const { req, res } = createMocks({
      headers: {
        host: 'http://localhost:3000',
      },
      cookies: {
        TEST: jwt.sign(user, secret),
      },
      params: {},
    });

    aclFn.mockImplementation(() => {
      return new Error('I am not here and this is not happening');
    });

    await cookie(req, res);

    const message = res._getData();
    const status = res.statusCode;

    expect(message).toEqual('Failed to retrieve user from ACL');
    expect(status).toEqual(500);
  });

  it.each([
    ['an API key', { api: true }],
    ['the cookie issued for an API key', { api: true, from_token: true }],
  ])('does not renew %s as a session cookie', async (_, claims) => {
    const secret = crypto.randomUUID();

    globalThis.xyzEnv.SECRET = secret;

    aclFn.mockClear();

    const { req, res } = createMocks({
      cookies: {
        TEST: jwt.sign(
          { email: 'test@geolytix.co.uk', roles: [], ...claims },
          secret,
        ),
      },
      params: {},
    });

    await cookie(req, res);

    expect(res.statusCode).toEqual(401);
    expect(res.getHeader('Set-Cookie')).toMatch(/^TEST=null; Max-Age=0;/);
    expect(aclFn).not.toHaveBeenCalled();
  });

  it('blocked user', async () => {
    const user = {
      email: 'test@geolytix.co.uk',
      roles: [],
      admin: false,
    };

    const expUser = {
      email: 'test@geolytix.co.uk',
      roles: [],
      admin: false,
      title: 'TEST',
    };

    const secret = crypto.randomUUID();

    globalThis.xyzEnv.SECRET = secret;

    const { req, res } = createMocks({
      headers: {
        host: 'http://localhost:3000',
      },
      cookies: {
        TEST: jwt.sign(user, secret),
      },
      params: {},
    });

    aclFn.mockImplementation(() => {
      user.blocked = true;
      return [user];
    });

    await cookie(req, res);

    const message = res._getData();
    const status = res.statusCode;

    expect(message).toEqual('Account is blocked');
    expect(status).toEqual(403);
  });

  it('carries the SAML logout claims over to the new cookie', async () => {
    const user = {
      email: 'test@geolytix.co.uk',
      roles: [],
      admin: false,
    };

    const samlUser = {
      email: 'test@geolytix.co.uk',
      roles: [],
      admin: false,
      nameID: 'name-id',
      nameIDFormat: 'urn:oasis:names:tc:SAML:2.0:nameid-format:persistent',
      nameQualifier: 'https://idp.example.com',
      sessionIndex: crypto.randomUUID(),
      spNameQualifier: 'https://sp.example.com',
    };

    const secret = crypto.randomUUID();

    globalThis.xyzEnv.SECRET = secret;

    const { req, res } = createMocks({
      headers: {
        host: 'http://localhost:3000',
      },
      cookies: {
        TEST: jwt.sign(samlUser, secret),
      },
      params: {},
    });

    aclFn.mockImplementation(() => {
      return [user];
    });

    await cookie(req, res);

    const header = res.getHeader('set-cookie');
    let token = {};

    //Split the values from the header
    header.split(';').forEach((cookie) => {
      const [name, value] = cookie.trim().split('=');

      if (name === 'TEST') {
        token = jwt.decode(value);
      }
    });

    expect(token).toMatchObject({
      nameID: samlUser.nameID,
      nameIDFormat: samlUser.nameIDFormat,
      nameQualifier: samlUser.nameQualifier,
      sessionIndex: samlUser.sessionIndex,
      spNameQualifier: samlUser.spNameQualifier,
    });
  });

  it('carries the authorization_provider property over to the new cookie', async () => {
    const user = {
      email: 'test@geolytix.co.uk',
      roles: [],
      admin: false,
    };

    const providerUser = {
      ...user,
      authorization_provider: 'openfga',
    };

    const secret = crypto.randomUUID();

    globalThis.xyzEnv.SECRET = secret;

    const { req, res } = createMocks({
      headers: {
        host: 'http://localhost:3000',
      },
      cookies: {
        TEST: jwt.sign(providerUser, secret),
      },
      params: {},
    });

    aclFn.mockImplementation(() => {
      return [user];
    });

    await cookie(req, res);

    const header = res.getHeader('set-cookie');
    let token = {};

    header.split(';').forEach((cookie) => {
      const [name, value] = cookie.trim().split('=');

      if (name === 'TEST') {
        token = jwt.decode(value);
      }
    });

    expect(token.authorization_provider).toBe('openfga');
  });
});
