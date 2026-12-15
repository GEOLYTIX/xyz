/**
## /user/jwtClaims

Export the jwtClaims function which generates the claims for signed user tokens.

@requires module:/utils/processEnv
@module /user/jwtClaims
*/

/**
@function jwtClaims

@description
The jwtClaims method returns a claims object to be included in a signed user token.

The [auth]{@link module:/user/auth}, [cookie]{@link module:/user/cookie}, [redirect]{@link module:/user/redirect}, [key]{@link module:/user/key} and [token]{@link module:/user/token} modules spread the claims into the payload after the user properties, so the claims replace any user properties with the same name.

The claims allow another service to authenticate its users through xyz by verifying the token type, issuer, and audience.

The `typ` claim distinguishes the kind of token. Session cookies take the `JWT_TYPE` value. The key module signs API keys with `typ: 'api'`, and the token module signs user tokens with `typ: 'token'`.

The claims are always included. The `typ` default and the other values are read from the `xyzEnv.JWT_TYPE`, `xyzEnv.JWT_ISSUER`, and `xyzEnv.JWT_AUDIENCE` variables, which the /utils/processEnv module defaults to `session`, `xyz`, and `xyz` when they are not set or empty. The defaults name the deployment itself; a service which verifies a different issuer or audience requires `JWT_ISSUER` and `JWT_AUDIENCE` to be set to match.

The `JWT_AUDIENCE` value is split on commas into the `aud` array. The /utils/processEnv module trims whitespace around each audience and drops empty audiences, eg. from a trailing comma. A value without any audience, eg. `,`, falls back to the `xyz` default.

@param {string} [typ=xyzEnv.JWT_TYPE] The typ claim. Defaults to the session type.
@returns {object} The claims object with typ, iss, and aud properties to be merged into the signed token payload.
*/
export default function jwtClaims(typ = xyzEnv.JWT_TYPE) {
  return {
    typ,
    iss: xyzEnv.JWT_ISSUER,
    aud: xyzEnv.JWT_AUDIENCE.split(','),
  };
}
