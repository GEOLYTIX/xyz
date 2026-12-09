/**
## /user/redirect

The module exports the default redirect method called from the default or a custom user authentication method.

@requires jsonwebtoken
@requires module:/user/acl

@module /user/redirect
*/

// biome-ignore assist/source/organizeImports: jsonwebtoken must be imported before the sign method is declared.
import jsonwebtoken from 'jsonwebtoken';
const { sign } = jsonwebtoken;
import acl from './acl.js';
import jwtClaims from './jwtClaims.js';

/**
@function redirect

@description
A user object from the acl module is performed with the lookup property flag in the provided user param. The lookup appends the login to the user's access_log.

A user cookie is signed with the jsonwebtoken library and set on the response header.

The method checks for a redirect location on the user object or a `_redirect` cookie and sets the location header to the redirect location or the base directory if no redirect target is found.

The redirect cookie is destroyed [set to NULL] with the response header.

The response is sent with a 302 status code to redirect the client to the location header URL.

@param {req} req HTTP request.
@param {res} res HTTP response.
@param {object} user The user object should contain an email property and optionally a lookup property which will trigger a lookup in the ACL for the user email to assign any additional properties from the ACL to the user object before signing the cookie.
@property {string} user.email The email property is required to lookup the user in the ACL and assign any additional properties to the user object before signing the cookie.
@property {boolean} [user.lookup] The lookup property flag will trigger a lookup in the ACL for the user email to assign any additional properties to the user object before signing the cookie.
@property {string} [user.redirect] Redirect target provided by an authentication flow such as SAML RelayState.
*/
export default async function redirect(req, res, user) {
  if (user.lookup) {
    if (acl === null) {
      return res.status(405).send('ACL unavailable.');
    }

    // The lookup records the login in the access_log, as a password login does in fromACL.
    const rows = await acl(
      `
      UPDATE acl_schema.acl_table
      SET access_log = array_append(access_log, $2)
      WHERE lower(email) = lower($1)
      RETURNING email, admin, language, roles, blocked, approved, verified;`,
      [user.email, accessLogEntry(req)],
    );

    if (rows instanceof Error) {
      res.setHeader(
        'Set-Cookie',
        `${xyzEnv.TITLE}=null; Max-Age=0; ${xyzEnv.COOKIE_PROPS}`,
      );
      return res.status(500).send('Failed to retrieve user from ACL');
    }

    if (!rows[0]) {
      return res.status(401).send('User not found.');
    }

    if (rows[0].blocked) {
      res.setHeader(
        'Set-Cookie',
        `${xyzEnv.TITLE}=null; Max-Age=0; ${xyzEnv.COOKIE_PROPS}`,
      );
      return res.status(403).send('User blocked in ACL.');
    }

    if (rows[0].verified === false) {
      return res.status(401).send('User not verified in ACL.');
    }

    if (rows[0].approved === false) {
      return res.status(401).send('User not approved in ACL.');
    }

    Object.assign(user, rows[0]);
  }

  const redirect = user.redirect || req.cookies?.[`${xyzEnv.TITLE}_redirect`];

  // The lookup flag and redirect target are instructions for this method and must not be signed into the user token.
  const claims = { ...user };
  delete claims.lookup;
  delete claims.redirect;

  let token;
  //If the user is granted from external providers,
  //These properties may already exist.
  if (!claims.exp)
    token = sign({ ...claims, ...jwtClaims() }, xyzEnv.SECRET, {
      expiresIn: xyzEnv.COOKIE_TTL,
      algorithm: xyzEnv.SECRET_ALGORITHM,
    });

  token ??= sign({ ...claims, ...jwtClaims() }, xyzEnv.SECRET, {
    algorithm: xyzEnv.SECRET_ALGORITHM,
  });

  const user_cookie = `${xyzEnv.TITLE}=${token}; Max-Age=${xyzEnv.COOKIE_TTL}; ${xyzEnv.COOKIE_PROPS}`;

  const redirect_cookie = `${xyzEnv.TITLE}_redirect=null; Max-Age=0; ${xyzEnv.COOKIE_PROPS}`;

  const location = redirectLocation(redirect);

  res.setHeader('Set-Cookie', [user_cookie, redirect_cookie]);
  res.setHeader('location', location);
  res.status(302).send();
}

/**
@function accessLogEntry

@description
Returns the access_log entry for a login, the timestamp and the forwarded remote address in the format written by fromACL.

@param {req} req HTTP request.

@returns {string} The access_log entry.
*/
function accessLogEntry(req) {
  const date = new Date().toISOString().replace(/\..*/, '');

  const forwarded = req.headers?.['x-forwarded-for'];

  const remote_address = /^[A-Za-z0-9.,_-\s]*$/.test(forwarded)
    ? forwarded
    : undefined;

  return `${date}@${remote_address}`;
}

/**
@function redirectLocation

@description
Returns the location to redirect to after a login.

A browser drops tabs and newlines from a URL and reads a backslash as a slash, so `/\evil.example` and `/<tab>/evil.example` resolve to another origin. A target with a backslash or a control character is therefore refused.

A relative target must start with `/` and resolve to the same origin as a placeholder base URL, which refuses `//evil.example` and `///evil.example`. An absolute target must have an origin listed in TRUSTED_RETURN_HOSTS. Any other target falls back to `DIR/`.

@param {string} [redirect] The URI encoded redirect target.

@returns {string} The redirect location.
*/
function redirectLocation(redirect) {
  if (!redirect) return `${xyzEnv.DIR}/`;

  try {
    const location = decodeURIComponent(redirect).replaceAll(';', '');

    if (/[\\\u0000-\u001f\u007f]/.test(location)) {
      return `${xyzEnv.DIR}/`;
    }

    const base = 'https://redirect.invalid';

    if (location.startsWith('/') && new URL(location, base).origin === base) {
      return location;
    }

    if (trustedReturnOrigin(location)) {
      return location;
    }
  } catch {
    // Fall through to the safe default for malformed cookie values.
  }

  return `${xyzEnv.DIR}/`;
}

/**
@function trustedReturnOrigin

@description
Checks whether an absolute redirect location's origin is present in the comma-separated TRUSTED_RETURN_HOSTS xyzEnvironment variable.

An absolute redirect target needs an explicit host allowlist rather than a broadened blanket rule, so this returns false whenever TRUSTED_RETURN_HOSTS is not configured.

@param {string} location Absolute URL to check.

@returns {boolean} Whether the location's origin is in the trusted host allowlist.
*/
function trustedReturnOrigin(location) {
  const trustedHosts = xyzEnv.TRUSTED_RETURN_HOSTS?.split(',');
  if (!trustedHosts) return false;

  const { origin } = new URL(location);
  return trustedHosts.includes(origin);
}
