/**
## /user/auth

The auth module is required by the XYZ API for request authorization.

A user_sessions{} object is declared in the module to store user sessions.

@requires module:/user/acl
@requires module:/user/fromACL
@requires jsonwebtoken
@requires module:/utils/processEnv

@module /user/auth
*/

import { createHash } from 'node:crypto';
import jwt from 'jsonwebtoken';
import acl from './acl.js';
import fromACL from './fromACL.js';
import jwtClaims from './jwtClaims.js';

const user_sessions = {};

/**
@function auth
@async

@description
The auth method returns a user object to be assigned as request parameter if a request is successfully authenticated.

Requests with authorization headers will return the user fromACL method.

Without a request parameter token [eg. API key], the token value will be extracted from a request cookie matching the TITLE xyzEnvironment variable.

The token will be verified by the JWT [jsonwebtoken] library.

With a valid signature the token will be resolved as a user object by the verify method.

The auth method checks either the request parameter token or user.session if enabled.

@param {req} req HTTP request.
@param {res} res HTTP response.
@property {Object} req.headers Request headers.
@property {Object} [headers.authorization] User authorization object.
@property {Object} req.params Request parameters.
@property {string} [params.token] JWT.
@property {Object} [req.cookies] Request cookies.

@returns {Promise<Object|Error>} Method resolves to either a user object or Error
*/
export default async function auth(req, res) {
  if (acl === null) return null;

  if (req.headers.authorization) {
    // Header requests authenticate every request and are not logins.
    const user = await fromACL(req, { authorization: true });
    if (user instanceof Error) {
      res.status(401).send(user.message);
      return;
    }
    return user;
  }

  // Get token from params or cookie.
  const token = req.params.token || req.cookies?.[xyzEnv.TITLE];

  // Return if there is no token to decode
  if (!token) return null;

  // Verify the token signature.
  let user;

  // A secret string is required to verify a token.
  if (!xyzEnv.SECRET) return null;

  try {
    user = jwt.verify(token, xyzEnv.SECRET, {
      algorithm: xyzEnv.SECRET_ALGORITHM,
    });
  } catch (err) {
    return err;
  }

  const tokenCheck = await checkParamToken(req, res, user);

  if (tokenCheck instanceof Error) {
    return tokenCheck;
  }

  const sessionCheck = await checkSession(req, res, user);

  if (sessionCheck instanceof Error) {
    return sessionCheck;
  }

  if (Array.isArray(user.roles)) {
    // Add default role * to all users.
    const roleSet = new Set(['*']);

    // Add partial dot roles to the roleSet.
    for (const role of user.roles) {
      const roleArr = [];
      for (const dotRole of role.split('.')) {
        roleArr.push(dotRole);
        roleSet.add(roleArr.join('.'));
      }
    }

    user.roles = Array.from(roleSet);
  }

  return user;
}

/**
@function checkParamToken
@async

@description
An API key can be provided as a request parameter token.

API key access does not have admin rights.

Every request from an API key user is checked against the ACL, whether the key is sent as a request param or as the cookie. The key is refused while the account is blocked, unverified or unapproved.

API keys do not expire. But changing the key in the ACL, or setting it to null, will immediately invalidate the key on successive checks.

A request with an API key param is given a cookie signed for the key. The cookie carries the `api_key` digest of the key and expires after `xyzEnv.COOKIE_TTL` seconds. The cookie is refused once its digest no longer matches the stored key, so changing or revoking the key also invalidates every cookie issued for it.

@param {req} req HTTP request.
@param {res} res HTTP response.
@property {Object} req.params Request parameters.
@property {string} params.token JWT.
@property {Object} [req.cookies] Request cookies.

@returns {Promise<Object|Error>} Method resolves to either a user object or Error
*/
async function checkParamToken(req, res, user) {
  // The user object has an API key. The ACL is checked whether the key is a request param or a cookie.
  if (user.api) {
    const err = await checkApiKey(req, user);

    if (err) return err;
  }

  // A parameter token is required for a token user and its cookie.
  if (!req.params.token) return;

  // Token access must not have admin rights.
  delete user.admin;

  // Flag the user to be created from a token.
  // It must not be possible to create a new token from a token user.
  user.from_token = true;

  // Check whether the token matches cookie.
  if (req.cookies?.[xyzEnv.TITLE] !== req.params.token) {
    setTokenCookie(req, res, user);
  }
}

/**
@function checkApiKey
@async

@description
Checks the ACL account of an API key user. The key is refused while the account is blocked, unverified or unapproved, or once the stored key has been revoked or changed.

A cookie which was signed for an API key request is not the stored key. Its `api_key` digest must match the digest of the stored key.

@param {req} req HTTP request.
@param {Object} user The user object decoded from the token.
@property {string} user.email The account email.
@property {string} [user.api_key] The key digest of a cookie signed for an API key request.

@returns {Promise<Error|undefined>} Resolves to an Error if the key is refused.
*/
async function checkApiKey(req, user) {
  // Retrieve stored API key from ACL.
  const rows = await acl(
    `
    SELECT api, blocked, verified, approved
    FROM acl_schema.acl_table
    WHERE lower(email) = lower($1);`,
    [user.email],
  );

  // The request for the stored API key has failed.
  if (rows instanceof Error) {
    return new Error('ACL not available.');
  }

  // The user does not exist.
  if (rows.length === 0) {
    return new Error('User not found.');
  }

  const [aclUser] = rows;

  if (aclUser.blocked) {
    return new Error('Account is blocked.');
  }

  // The same account checks as for issuing a key in user/key.js.
  if (!aclUser.verified || !aclUser.approved) {
    return new Error('Account is not verified or approved.');
  }

  // The key has been revoked.
  if (!aclUser.api) {
    return new Error('API Key mismatch.');
  }

  // A cookie which was signed for an API key request is not the stored key.
  const keyCookie = !req.params.token && user.from_token;

  // The cookie must have been issued for the stored key.
  if (keyCookie) {
    if (user.api_key !== keyDigest(aclUser.api)) {
      return new Error('API Key mismatch.');
    }
    return;
  }

  // API keys do not expire.
  // The stored key must match the request param token, or a key sent as the cookie.
  if (aclUser.api !== (req.params.token || req.cookies?.[xyzEnv.TITLE])) {
    return new Error('API Key mismatch.');
  }
}

/**
@function setTokenCookie

@description
Signs a cookie for a request param token user and assigns it to the response.

A token without expiry, eg. an API key, must not issue a cookie without expiry. The cookie then expires after `xyzEnv.COOKIE_TTL` seconds from now. The cookie for an API key carries the `api_key` digest of the key, so changing or revoking the key invalidates the cookie.

@param {req} req HTTP request.
@param {res} res HTTP response.
@param {Object} user The token user.
*/
function setTokenCookie(req, res, user) {
  const payload = { ...user, ...jwtClaims() };

  const options = { algorithm: xyzEnv.SECRET_ALGORITHM };

  // The iat of the token is dropped to sign the cookie expiry from now.
  if (!user.exp) {
    delete payload.iat;
    options.expiresIn = xyzEnv.COOKIE_TTL;
  }

  // Bind the cookie to the API key.
  if (user.api) {
    payload.api_key = keyDigest(req.params.token);
  }

  // Create and assign a new cookie for the user.
  const cookie = jwt.sign(payload, xyzEnv.SECRET, options);

  res.setHeader(
    'Set-Cookie',
    `${xyzEnv.TITLE}=${cookie}; Max-Age=${(user.exp && user.exp - user.iat) || xyzEnv.COOKIE_TTL}; ${xyzEnv.COOKIE_PROPS}`,
  );
}

/**
@function keyDigest

@description
Returns the SHA-256 digest of an API key. The digest is signed into the cookie issued for an API key request to bind the cookie to the key. The digest does not reveal the key.

@param {string} key API key.
@returns {string} base64url digest.
*/
function keyDigest(key) {
  return createHash('sha256').update(key).digest('base64url');
}

/**
@function checkSession
@async

@description
Will return if sessions are not enabled via USER_SESSION xyzEnvironment variable.

A user must have a session key which is either stored in the user_sessions object or will be validated against the session key in the ACL.

Validated session keys are stored in the user_sessions object to prevent excessive requests to the ACL for the same user from the same process.

The session key will be updated on login, eg. on a different device. This will invalidate the existing session key on devices previously logged in.

An error is returned if the ACL lookup finds no record for the user, so the cookie is cleared with a 401 response. The lookup is skipped for a session stored in the user_sessions object, so removing a user from the ACL does not end a session this process has already validated.

@param {req} req HTTP request.
@param {user} user User object.
@property {Object} req.params Request parameters.
@property {string} [params.token] JWT.

@returns {Promise<Object|Error>} Method resolves to either a user object or Error
*/

async function checkSession(req, res, user) {
  // Session checks are not applicable for requests with token.
  if (req.params.token) return;

  // USER_SESSION has not been enabled.
  if (!xyzEnv.USER_SESSION) return;

  // A user.session must be provided if enabled.
  if (!user.session) {
    return new Error('No user.session provided.');
  }

  // The session token is stored in the user_session object.
  if (Object.hasOwn(user_sessions, user.email)) {
    // The stored session doesn't match the token user session.
    if (user_sessions[user.email] !== user.session) {
      // Delete the user_session
      delete user_sessions[user.email];
    }
  }

  if (!Object.hasOwn(user_sessions, user.email)) {
    // Get session from the ACL.
    const rows = await acl(
      `
      SELECT session
      FROM acl_schema.acl_table
      WHERE lower(email) = lower($1);`,
      [user.email],
    );

    // The request for the stored session has failed.
    if (rows instanceof Error) {
      return new Error('Failed to validate ACL for user session.');
    }

    // The user has been removed from the ACL.
    if (rows.length === 0) {
      return new Error('User not found.');
    }

    if (user.session !== rows[0].session) {
      // The stored session doesn't match user.session.
      return new Error('Session has been terminated.');
    }

    // Store user.session in user_sessions object.
    user_sessions[user.email] = user.session;
  }
}
