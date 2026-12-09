import jwt from 'jsonwebtoken';
import { createMocks } from 'node-mocks-http';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const aclFn = vi.fn();
vi.mock('@geolytix/xyz-app/mod/user/acl.js', () => ({
  default: (...args) => aclFn(...args),
}));

globalThis.xyzEnv = {
  COOKIE_TTL: 3600,
  DIR: '/app',
  SECRET: 'test-secret',
  SECRET_ALGORITHM: 'HS256',
  JWT_TYPE: 'session',
  JWT_ISSUER: 'xyz',
  JWT_AUDIENCE: 'xyz',
  TITLE: 'TEST_APP',
};

describe('redirect:', async () => {
  const { default: redirect } = await import(
    '@geolytix/xyz-app/mod/user/redirect.js'
  );

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('looks up ACL details, signs a cookie, clears redirect cookie, and redirects', async () => {
    aclFn.mockResolvedValueOnce([
      {
        admin: true,
        approved: true,
        blocked: false,
        email: 'test@example.com',
        language: 'en',
        roles: ['admin'],
        verified: true,
      },
    ]);

    const { req, res } = createMocks({
      cookies: {
        TEST_APP_redirect: encodeURIComponent('/app/dashboard'),
      },
      headers: { host: 'example.com' },
    });

    await redirect(req, res, { email: 'test@example.com', lookup: true });

    const cookies = res.getHeader('Set-Cookie');
    const token = cookies[0].match(/^TEST_APP=([^;]+)/)[1];

    expect(aclFn).toHaveBeenCalledWith(
      expect.stringContaining('array_append(access_log, $2)'),
      [
        'test@example.com',
        expect.stringMatching(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d@/),
      ],
    );
    expect(jwt.verify(token, 'test-secret')).toMatchObject({
      admin: true,
      email: 'test@example.com',
      language: 'en',
      roles: ['admin'],
      typ: 'session',
      iss: 'xyz',
      aud: ['xyz'],
    });
    expect(jwt.decode(token)).not.toHaveProperty('lookup');
    expect(cookies[1]).toEqual('TEST_APP_redirect=null; Max-Age=0; undefined');
    expect(res.statusCode).toBe(302);
    expect(res.getHeader('location')).toBe('/app/dashboard');
  });

  it('appends the forwarded address to the access_log entry', async () => {
    aclFn.mockResolvedValueOnce([
      { approved: true, email: 'test@example.com', verified: true },
    ]);

    const { req, res } = createMocks({
      headers: { 'x-forwarded-for': '203.0.113.7' },
    });

    await redirect(req, res, { email: 'test@example.com', lookup: true });

    expect(aclFn.mock.calls[0][1][1]).toMatch(/@203\.0\.113\.7$/);
  });

  it('does not write an unsafe forwarded header into the access_log', async () => {
    aclFn.mockResolvedValueOnce([
      { approved: true, email: 'test@example.com', verified: true },
    ]);

    const { req, res } = createMocks({
      headers: { 'x-forwarded-for': "1.2.3.4'); DROP TABLE x;--" },
    });

    await redirect(req, res, { email: 'test@example.com', lookup: true });

    expect(aclFn.mock.calls[0][1][1]).toMatch(/@undefined$/);
  });

  it('rejects missing ACL users instead of signing the provided user', async () => {
    aclFn.mockResolvedValueOnce([]);

    const { req, res } = createMocks({
      headers: { host: 'localhost:3000' },
    });

    await redirect(req, res, { email: 'missing@example.com', lookup: true });

    expect(res.statusCode).toBe(401);
    expect(res._getData()).toBe('User not found.');
    expect(res.getHeader('Set-Cookie')).toBeUndefined();
  });

  it('rejects blocked ACL users and clears the user cookie', async () => {
    aclFn.mockResolvedValueOnce([
      {
        blocked: true,
        email: 'blocked@example.com',
      },
    ]);

    const { req, res } = createMocks({
      headers: { host: 'localhost:3000' },
    });

    await redirect(req, res, { email: 'blocked@example.com', lookup: true });

    const header = res.getHeader('Set-Cookie');

    expect(res.statusCode).toBe(403);
    expect(res._getData()).toBe('User blocked in ACL.');
    expect(header).toBe('TEST_APP=null; Max-Age=0; undefined');
  });

  it('falls back to DIR for unsafe redirect cookie values', async () => {
    const { req, res } = createMocks({
      cookies: {
        TEST_APP_redirect: encodeURIComponent('//example.com/phish'),
      },
      headers: { host: 'localhost:3000' },
    });

    await redirect(req, res, { email: 'test@example.com' });

    expect(res.getHeader('location')).toBe('/app/');
  });

  it.each([
    ['a backslash', '/\\evil.example'],
    ['a leading backslash', '\\\\evil.example'],
    ['a tab', '/\t/evil.example'],
    ['a vertical tab', '/\u000b/evil.example'],
    ['a newline', '/\n/evil.example'],
    ['three slashes', '///evil.example'],
  ])(
    'falls back to DIR for a relative return_to with %s',
    async (_, target) => {
      const { req, res } = createMocks({
        cookies: {
          TEST_APP_redirect: encodeURIComponent(target),
        },
        headers: { host: 'localhost:3000' },
      });

      await redirect(req, res, { email: 'test@example.com' });

      expect(res.getHeader('location')).toBe('/app/');
    },
  );

  it('falls back to DIR for a RelayState redirect with a backslash', async () => {
    const { req, res } = createMocks({
      headers: { host: 'localhost:3000' },
    });

    await redirect(req, res, {
      email: 'test@example.com',
      redirect: '/\\evil.example',
    });

    expect(res.getHeader('location')).toBe('/app/');
  });

  it('falls back to DIR for a trusted absolute return_to with a tab', async () => {
    globalThis.xyzEnv = {
      ...globalThis.xyzEnv,
      TRUSTED_RETURN_HOSTS: 'https://admin.geolytix.dev',
    };

    const { req, res } = createMocks({
      cookies: {
        TEST_APP_redirect: encodeURIComponent(
          'https://admin.geolytix.dev/\tlist',
        ),
      },
      headers: { host: 'localhost:3000' },
    });

    await redirect(req, res, { email: 'test@example.com' });

    expect(res.getHeader('location')).toBe('/app/');

    delete globalThis.xyzEnv.TRUSTED_RETURN_HOSTS;
  });

  it('keeps the query and hash of a relative return_to', async () => {
    const { req, res } = createMocks({
      cookies: {
        TEST_APP_redirect: encodeURIComponent(
          '/app/dashboard?locale=uk&layer=a#view',
        ),
      },
      headers: { host: 'localhost:3000' },
    });

    await redirect(req, res, { email: 'test@example.com' });

    expect(res.getHeader('location')).toBe(
      '/app/dashboard?locale=uk&layer=a#view',
    );
  });

  it('falls back to DIR for an absolute return_to whose origin is not trusted', async () => {
    const { req, res } = createMocks({
      cookies: {
        TEST_APP_redirect: encodeURIComponent('https://evil.example/steal'),
      },
      headers: { host: 'localhost:3000' },
    });

    await redirect(req, res, { email: 'test@example.com' });

    expect(res.getHeader('location')).toBe('/app/');
  });

  it('accepts an absolute return_to whose origin is in TRUSTED_RETURN_HOSTS', async () => {
    globalThis.xyzEnv = {
      ...globalThis.xyzEnv,
      TRUSTED_RETURN_HOSTS: 'https://admin.geolytix.dev,https://other.test',
    };

    const { req, res } = createMocks({
      cookies: {
        TEST_APP_redirect: encodeURIComponent(
          'https://admin.geolytix.dev/tenant/list',
        ),
      },
      headers: { host: 'localhost:3000' },
    });

    await redirect(req, res, { email: 'test@example.com' });

    expect(res.getHeader('location')).toBe(
      'https://admin.geolytix.dev/tenant/list',
    );

    delete globalThis.xyzEnv.TRUSTED_RETURN_HOSTS;
  });
});
