/**
## fromACL

This module exports the fromACL method to request and validate a user from the ACL.

@requires module:/user/acl
@requires module:/utils/reqHost
@requires module:/utils/mailer
@requires module:/utils/languageTemplates
@requires bcrypt
@requires crypto
@requires module:/utils/processEnv

@module /user/fromACL
*/

import { randomBytes } from 'node:crypto';
import { compare } from 'bcrypt';
import languageTemplates from '../utils/languageTemplates.js';
import reqHost from '../utils/reqHost.js';
import mailer from '../utils/resend.js';
import acl from './acl.js';

export default !acl ? null : fromACL;

/**
@function fromACL
@async

@description
Creates a request object for the getUser(request) method argument.
The request.email and request.password are taken from the req.body or authorization header.

The credentials in an authorization header are split on the first `:`, so a password may contain a colon.

The caller decides whether the request is a header request. The [auth module]{@link module:/user/auth} passes `options.authorization` for a request authorized by its header; getUser neither appends it to the access_log nor writes a new session key for it. A login POST is always a login, even if its credentials are sent in an authorization header.

@param {Object} req The request object.
@param {string} [req.body.email] The email address of the user.
@param {string} [req.body.password] The password of the user.
@param {string} [req.params.language] The language for the user.
@param {Object} req.headers The request headers.
@param {string} [req.headers.authorization] The authorization header containing the email and password.
@param {Object} [options]
@param {boolean} [options.authorization] The request is authorized by its authorization header and is not a login.

@returns {Promise<Object|Error>}
Validated user object or an Error if authentication fails.
*/
async function fromACL(req, options = {}) {
  const request = {
    authorization: options.authorization === true,
    date: new Date(),
    email: req.body?.email,
    headers: req.headers,
    host: reqHost(req),
    language: req.params.language,
    password: req.body?.password,
  };

  if (req.headers.authorization) {
    const user_string = Buffer.from(
      req.headers.authorization.split(' ')[1],
      'base64',
    ).toString();

    // Split on the first colon only, the password may contain colons.
    const separator = user_string.indexOf(':');

    request.email =
      separator === -1 ? user_string : user_string.slice(0, separator);

    request.password =
      separator === -1 ? undefined : user_string.slice(separator + 1);
  }

  // Get remote_address param from request headers.
  request.remote_address = /^[A-Za-z0-9.,_-\s]*$/.test(
    req.headers['x-forwarded-for'],
  )
    ? req.headers['x-forwarded-for']
    : undefined;

  if (!request.email)
    return new Error(
      await languageTemplates({
        language: request.language,
        template: 'missing_email',
      }),
    );

  if (!request.password)
    return new Error(
      await languageTemplates({
        language: request.language,
        template: 'missing_password',
      }),
    );

  const user = await getUser(request);

  if (user === undefined) {
    // This will happen when a user has a null password.
    return new Error('auth_failed');
  }

  return user;
}

/**
@function getUser

@description
Retrieves the user from the ACL and updates the access_log property.

A request with authorization header credentials is not appended to the access_log, and does not replace the session key in the ACL. The credentials are checked on every header request; logging them or replacing the session would grow the access_log with every request and log the same user out of a browser session when `xyzEnv.USER_SESSION` is enabled.

With `xyzEnv.USER_SESSION` enabled a header request selects the stored session key and assigns it to the user, so a token signed from the user, eg. by [/api/user/token]{@link module:/user/token}, passes the session check. A new session key is only written if none is stored.

Will call userExpiry method to check whether user approval has expired.

Will check whether the request.password matches stored user password.

Will call failedLogin method if user object can not be validated.

Returns a validated user object or Error.

@param {Object} request The request object.
@param {string} request.email The email address of the user.
@param {Date} request.date The current date and time.
@param {string} request.remote_address The IP address of the client.
@param {string} request.language The language for the user.
@param {string} request.host The host for the account verification email.
@param {boolean} [request.authorization] The credentials are from an authorization header.
@returns {Promise<Object|Error>} A Promise that resolves with the user object, an Error, or null if the user is not found.
*/

async function getUser(request) {
  // A header request reuses the stored session key.
  const selectSession = xyzEnv.USER_SESSION && request.authorization;

  const rows = await selectUser(request, selectSession);

  if (rows instanceof Error)
    return new Error(
      await languageTemplates({
        language: request.language,
        template: 'failed_query',
      }),
    );

  // Get user record from first row.
  const user = rows[0];

  // If there is no user in the ACL, or the user has no password, do not throw error.
  if (!user?.password) return;

  const invalid = await validateUser(user, request);

  if (invalid) return invalid;

  // Check password from post body against encrypted password from ACL.
  if (!(await compare(request.password, user.password))) {
    return await failedLogin(user, request);
  }

  // password must be removed after check
  delete user.password;

  // A header request must not replace the session of a browser login.
  if (selectSession && user.session) return user;

  return await storeSession(user, request);
}

/**
@function selectUser
@async

@description
Selects the user record matched by the request email from the ACL.

Header requests select the user. Logins update the access_log and return the user record.

@param {Object} request The request object.
@param {string} request.email The email address of the user.
@param {Date} request.date The current date and time.
@param {string} request.remote_address The IP address of the client.
@param {boolean} [request.authorization] The credentials are from an authorization header.
@param {boolean} selectSession Select the stored session key.
@returns {Promise<Array|Error>} The ACL rows or an Error if the query failed.
*/
async function selectUser(request, selectSession) {
  const fields = `email, roles, language, blocked, approved, approved_by, verified, admin, password${xyzEnv.APPROVAL_EXPIRY ? ', expires_on' : ''}${selectSession ? ', session' : ''}`;

  if (request.authorization) {
    return await acl(
      `
    SELECT ${fields}
    FROM acl_schema.acl_table
    WHERE lower(email) = lower($1);`,
      [request.email],
    );
  }

  return await acl(
    `
    UPDATE acl_schema.acl_table
    SET access_log = array_append(access_log, '${request.date.toISOString().replace(/\..*/, '')}@${request.remote_address}')
    WHERE lower(email) = lower($1)
    RETURNING ${fields};`,
    [request.email],
  );
}

/**
@function validateUser
@async

@description
Checks whether the user account may login. The account must not be blocked or expired, and must be verified and approved.

Removes the blocked flag from the user object.

@param {Object} user The user record from the ACL.
@param {Object} request The request object.
@returns {Promise<Error|undefined>} An Error if the user may not login.
*/
async function validateUser(user, request) {
  // Blocked user cannot login.
  if (user.blocked) {
    return new Error(
      await languageTemplates({
        language: user.language,
        template: 'user_blocked',
      }),
    );
  }

  // Removes blocked.false flag from user object.
  delete user.blocked;

  // Check whether the user approval may have expired.
  if (await userExpiry(user, request)) {
    return new Error(
      await languageTemplates({
        language: user.language,
        template: 'user_expired',
      }),
    );
  }

  // Accounts must be verified and approved for login
  if (!user.verified || !user.approved) {
    return new Error('user_not_verified');
  }
}

/**
@function storeSession
@async

@description
A login, or a header request for a user without a stored session, gets a new session key if `xyzEnv.USER_SESSION` is enabled. The session key is stored in the ACL.

@param {Object} user The validated user object.
@param {Object} request The request object.
@param {string} request.email The email address of the user.
@returns {Promise<Object|Error>} The user object or an Error if the session could not be stored.
*/
async function storeSession(user, request) {
  delete user.session;

  if (!xyzEnv.USER_SESSION) return user;

  // Create a random session token.
  user.session = randomBytes(10).toString('hex');

  // Store session token in ACL.
  const rows = await acl(
    `
    UPDATE acl_schema.acl_table
    SET session = '${user.session}'
    WHERE lower(email) = lower($1)`,
    [request.email],
  );

  // The ACL table may not have a session column.
  if (rows instanceof Error) {
    return new Error('Unable to store session.');
  }

  return user;
}

/**
@function userExpiry
@async

@description
Checks whether an user approval has expired if enabled with `xyzEnv.APPROVAL_EXPIRY`.

A user account will expire if the user object has an expires_on integer data which is smaller than the current Date.

The approval will be removed from the user record in the ACL.

Admin user accounts do not expire.

@param {Object} user The user object.
@param {Object} request The request object.
@param {string} request.email - The email address of the user.
@param {string} request.language - The language for the user.
@returns {Promise<boolean>} A Promise that resolves with a boolean indicating if the user account has expired.
*/

async function userExpiry(user, request) {
  // Admin accounts do not not expire.
  if (user.admin) return false;

  // APPROVAL_EXPIRY is not configured.
  if (!xyzEnv.APPROVAL_EXPIRY) return false;

  // Check whether user is expired.
  if (user.expires_on !== null && user.expires_on < Date.now() / 1000) {
    if (user.approved) {
      // Remove approval of expired user.
      await acl(
        `
        UPDATE acl_schema.acl_table
        SET approved = false
        WHERE lower(email) = lower($1);`,
        [request.email],
      );
    }

    // User approval has expired.
    return true;
  }
}

/**
@function failedLogin
@async

@description
Handles a failed login attempts.

Increases a counter of failed attempts in the user ACL record.

The user account will be locked if the failed attempts exceed the maxFailed attempts from `xyzEnv.FAILED_ATTEMPTS`. maxFailed attempts defaults to 3.

Verification will be removed and a verification token will stored in the ACL if a user account is getting locked.

An email with the verification token is sent to the user notifying that the account has been locked and asking to renew verification.

It is recommended to reset the password for the account if this happens.

@param {Object} user The user for which login has failed.
@param {Object} request The request object.
@property {string} request.email The email address of the user.
@property {string} request.language The language for the user.
@property {string} request.host The host for the account verification email.
@property {string} request.remote_address The IP address of the client.

@returns {Promise<Error>} A Promise that resolves with an Error.
*/

const maxFailedAttempts = Number.parseInt(xyzEnv.FAILED_ATTEMPTS);

async function failedLogin(user, request) {
  // Increase failed login attempts counter by 1.
  let rows = await acl(
    `
    UPDATE acl_schema.acl_table
    SET failedattempts = failedattempts + 1
    WHERE lower(email) = lower($1)
    RETURNING failedattempts;`,
    [user.email],
  );

  if (rows instanceof Error) {
    return new Error(
      await languageTemplates({
        language: request.language,
        template: 'failed_query',
      }),
    );
  }

  // Check whether failed login attempts exceeds limit.
  if (rows[0]?.failedattempts === maxFailedAttempts) {
    // Create a verificationtoken.
    const verificationtoken = randomBytes(20).toString('hex');

    // Store verificationtoken and remove verification status.
    rows = await acl(
      `
      UPDATE acl_schema.acl_table
      SET
        verified = false,
        verificationtoken = '${verificationtoken}'
      WHERE lower(email) = lower($1);`,
      [user.email],
    );

    if (rows instanceof Error) {
      return new Error(
        await languageTemplates({
          language: request.language,
          template: 'failed_query',
        }),
      );
    }

    await mailer.send({
      failed_attempts: maxFailedAttempts,
      host: request.host,
      language: request.language,
      remote_address: request.remote_address,
      template: 'locked_account',
      to: user.email,
      verificationtoken,
    });

    return new Error(
      await languageTemplates({
        language: request.language,
        template: 'user_locked',
      }),
    );
  }

  if (rows[0]?.failedattempts > maxFailedAttempts) {
    // Only email once the limit is matched not on every subsequent failed attempt.
    return new Error('auth_failed');
  }

  // Login has failed but account is not locked (yet).
  await mailer.send({
    host: request.host,
    language: request.language,
    remote_address: request.remote_address,
    template: 'login_incorrect',
    to: user.email,
  });

  return new Error('auth_failed');
}
