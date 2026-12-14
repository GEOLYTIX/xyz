/**
## /user/cookie

Exports the [user] cookie method for the /api/user/cookie route.

@requires module:/user/acl
@requires module:/user/login
@requires jsonwebtoken
@requires module:/utils/processEnv

@module /user/cookie
*/

import jwt from 'jsonwebtoken';
import acl from './acl.js';
import jwtClaims from './jwtClaims.js';
import login from './login.js';

/**
The claims of a SAML login which are carried over to a refreshed token. The SAML app builds the LogoutRequest to the IdP from them.
*/
const SAML_LOGOUT_CLAIMS = [
  'nameID',
  'nameIDFormat',
  'nameQualifier',
  'sessionIndex',
  'spNameQualifier',
];

/**
@function cookie
@async

@description
The cookie method attempts to find a request cookie matching the `xyzEnv.TITLE` variable.

The cookie will be destroyed [set to NULL] with detroy request parameter truthy.

The cookie method will use the jsonwebtoken library to verify the existing cookie.

If verified successfully a new token with updated user credentials will be signed.

The `xyzEnv.SECRET` variable will be used to sign the token.

The `xyzEnv.COOKIE_TTL` will be set as time to life for the cookie set on the response header.

The token user will be sent back to the client.

A cookie with an `api` claim, ie. an API key or the cookie issued for an API key request, is not renewed. The cookie is cleared with a 401, so revoking or changing the key cannot be bypassed by a renewed session cookie.

@param {req} req HTTP request.
@param {res} res HTTP response.
@property {Object} [req.cookies] The request cookies object.
@property {boolean} [req.params.destroy] URL parameter flag whether the cookie should be destroyed.
@property {boolean} [req.params.create] URL parameter flag whether a new cookie should be created.
*/
export default async function cookie(req, res) {
  // acl module will export an empty require object without the ACL being configured.
  if (acl === null) {
    return res.send(null);
  }

  if (req.params.create) {
    return login(req, res);
  }

  const cookie = req.cookies?.[xyzEnv.TITLE];

  if (!cookie) {
    return res.send(false);
  }

  if (req.params.destroy) {
    // Remove cookie.
    res.setHeader(
      'Set-Cookie',
      `${xyzEnv.TITLE}=null; Max-Age=0; ${xyzEnv.COOKIE_PROPS}`,
    );
    return res.send('This too shall pass');
  }

  // Verify current cookie
  jwt.verify(
    cookie,
    xyzEnv.SECRET,
    { algorithm: xyzEnv.SECRET_ALGORITHM },
    async (err, payload) => {
      if (err) {
        return res
          .status(401)
          .setHeader('Content-Type', 'plain/text')
          .send('Invalid token');
      }

      // An API key, or the cookie issued for it, must not be renewed as a session cookie. The renewed cookie would not carry the api claim, and revoking or changing the key would not invalidate it.
      if (payload.api) {
        res.setHeader(
          'Set-Cookie',
          `${xyzEnv.TITLE}=null; Max-Age=0; ${xyzEnv.COOKIE_PROPS}`,
        );
        return res
          .status(401)
          .setHeader('Content-Type', 'plain/text')
          .send('An API key cookie cannot be renewed');
      }

      // Get updated user credentials from ACL
      const rows = await acl(
        `
        SELECT email, admin, language, roles, blocked
        FROM acl_schema.acl_table
        WHERE lower(email) = lower($1);`,
        [payload.email],
      );

      if (rows instanceof Error) {
        res.setHeader(
          'Set-Cookie',
          `${xyzEnv.TITLE}=null; Max-Age=0; ${xyzEnv.COOKIE_PROPS}`,
        );
        return res.status(500).send('Failed to retrieve user from ACL');
      }

      const user = { ...rows[0] };

      user.email = payload.email;

      // Admin rights should not be added if not provided from a token.
      user.admin &&= payload.admin;

      // Assign title identifier to user object.
      user.title = xyzEnv.TITLE;

      if (user.blocked) {
        res.setHeader(
          'Set-Cookie',
          `${xyzEnv.TITLE}=null; Max-Age=0; ${xyzEnv.COOKIE_PROPS}`,
        );
        return res.status(403).send('Account is blocked');
      }

      if (payload.session) {
        user.session = payload.session;
      }

      // The authorization_provider property is assigned by a composing host and is not stored in the ACL. The property must be carried over from the current token.
      if (payload.authorization_provider) {
        user.authorization_provider = payload.authorization_provider;
      }

      // The SAML NameID and session are not stored in the ACL and must be carried over from the current token. A LogoutRequest to the IdP is built from them, and some IdPs reject a LogoutRequest without the NameID format and qualifiers of the login.
      for (const key of SAML_LOGOUT_CLAIMS) {
        if (payload[key]) {
          user[key] = payload[key];
        }
      }

      const token = jwt.sign({ ...user, ...jwtClaims() }, xyzEnv.SECRET, {
        expiresIn: xyzEnv.COOKIE_TTL,
        algorithm: xyzEnv.SECRET_ALGORITHM,
      });

      res.setHeader(
        'Set-Cookie',
        `${xyzEnv.TITLE}=${token}; Max-Age=${xyzEnv.COOKIE_TTL}; ${xyzEnv.COOKIE_PROPS}`,
      );

      res.send(user);
    },
  );
}
