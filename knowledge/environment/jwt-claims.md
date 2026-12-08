---
type: Environment Variable
title: Session token claims
description: JWT_TYPE, JWT_ISSUER and JWT_AUDIENCE set the typ, iss and aud claims of signed user tokens.
resource: ../../apps/xyz/mod/user/jwtClaims.js
tags: [xyz, environment, security, auth, jwt]
status: draft
x-xyz-variables: [JWT_TYPE, JWT_ISSUER, JWT_AUDIENCE]
sources:
  - resource: ../../apps/xyz/mod/user/jwtClaims.js
  - resource: ../../apps/xyz/mod/utils/processEnv.js
  - resource: ../../apps/xyz/mod/user/redirect.js
  - resource: ../../apps/xyz/mod/user/auth.js
  - resource: ../../apps/xyz/mod/user/cookie.js
  - resource: ../../apps/xyz/tests/mod/user/jwtClaims.test.mjs
  - resource: ../../apps/xyz/tests/mod/utils/processEnv.test.mjs
---
# Session token claims

The user cookie XYZ signs, whether at login (redirect), on cookie renewal or in
the auth module, merges the claims returned by `jwtClaims()`:

| Variable | Claim | Default |
|---|---|---|
| `JWT_TYPE` | `typ` | `session` |
| `JWT_ISSUER` | `iss` | `xyz` |
| `JWT_AUDIENCE` | `aud` | `xyz` |

`JWT_AUDIENCE` is split on commas, so `aud` is always an array, eg.
`JWT_AUDIENCE=xyz,other-service` gives `["xyz", "other-service"]`.

The claims let another service authenticate users through XYZ by verifying the
token type, issuer and audience. A service that verifies against fixed names
needs `JWT_ISSUER` and `JWT_AUDIENCE` set to match. XYZ itself does not check
the claims when it verifies a token.

`/api/user/token` and `/api/user/key` do not add the claims themselves. A
token from `/api/user/token` signs the requesting user as decoded from the
session cookie, so it inherits the cookie's `typ`, `iss` and `aud`; its `typ`
is `session` like the cookie's, and the values are those the cookie was signed
with. An API key is signed from its email, roles and `api` claim only, so it
carries no `typ`, `iss` or `aud`. Signing both with their own claims is tracked
in [#3166](https://github.com/GEOLYTIX/xyz/issues/3166).

The defaults are applied in `processEnv.js` with `||=`, like most XYZ defaults,
so they also replace an empty value, as declared by a varlock schema without a
value. Whitespace around each audience is trimmed and empty audiences are
dropped, so `xyz, other,` gives `["xyz", "other"]`. A value without any
audience, eg. `,`, also falls back to `xyz`.

Changing these values invalidates tokens for any service which verifies the
previous claims.
