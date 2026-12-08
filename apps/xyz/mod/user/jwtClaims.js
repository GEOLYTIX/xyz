/**
## /user/jwtClaims

Export the jwtClaims function which generates the claims for a signed user [session] cookie token.

@requires module:/utils/processEnv
@module /user/jwtClaims
*/

/**
@function jwtClaims

@description
The jwtClaims method returns a claims object to be included in a signed user [session] cookie token.

The [auth]{@link module:/user/auth}, [cookie]{@link module:/user/cookie}, and [redirect]{@link module:/user/redirect} modules spread the claims into the payload after the user properties, so the claims replace any user properties with the same name. The [key]{@link module:/user/key} and [token]{@link module:/user/token} modules do not add the claims. An API key is signed without them. A token from the token module signs the user decoded from the session cookie, so it inherits the cookie's claims, including `typ`.

The claims allow another service to authenticate its users through xyz by verifying the token type, issuer, and audience.

The `typ` claim distinguishes a session token from a key.js API-key token, which has no `typ`. It does not distinguish a session token from a token.js user token, which carries the session's `typ`.

The claims are always included. Their values are read from the `xyzEnv.JWT_TYPE`, `xyzEnv.JWT_ISSUER`, and `xyzEnv.JWT_AUDIENCE` variables, which the /utils/processEnv module defaults to `session`, `xyz`, and `xyz` when they are not set or empty. The defaults name the deployment itself; a service which verifies a different issuer or audience requires `JWT_ISSUER` and `JWT_AUDIENCE` to be set to match.

The `JWT_AUDIENCE` value is split on commas into the `aud` array. The /utils/processEnv module trims whitespace around each audience and drops empty audiences, eg. from a trailing comma. A value without any audience, eg. `,`, falls back to the `xyz` default.

@returns {object} The claims object with typ, iss, and aud properties to be merged into the signed token payload.
*/
export default function jwtClaims() {
  return {
    typ: xyzEnv.JWT_TYPE,
    iss: xyzEnv.JWT_ISSUER,
    aud: xyzEnv.JWT_AUDIENCE.split(','),
  };
}
