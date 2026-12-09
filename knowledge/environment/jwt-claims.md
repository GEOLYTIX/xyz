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
  - resource: ../../apps/xyz/mod/user/token.js
  - resource: ../../apps/xyz/mod/user/key.js
  - resource: ../../apps/xyz/tests/mod/user/jwtClaims.test.mjs
  - resource: ../../apps/xyz/tests/mod/user/token.test.mjs
  - resource: ../../apps/xyz/tests/mod/user/key.test.mjs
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

Tokens from `/api/user/token` and API keys from `/api/user/key` carry the
current `iss` and `aud` with their own `typ`, so a service can tell them from
a session cookie:

| Token | `typ` |
|---|---|
| Session cookie | `JWT_TYPE` |
| `/api/user/token` | `token` |
| `/api/user/key` | `api` |

`token` and `api` are reserved. Set `JWT_TYPE` to neither, or session cookies
carry the same `typ` as user tokens or API keys; `processEnv.js` warns on
startup if it is.

A user token replaces the `typ`, `iss` and `aud` it would inherit from the
session cookie. API keys do not expire; a key created before v5.1.1 carries no
claims until the user requests a new one. A token or key sent as a `token`
param is re-issued as a session cookie with `JWT_TYPE`.

The defaults are applied in `processEnv.js` with `||=`, like most XYZ defaults,
so they also replace an empty value, as declared by a varlock schema without a
value. Whitespace around each audience is trimmed and empty audiences are
dropped, so `xyz, other,` gives `["xyz", "other"]`. A value without any
audience, eg. `,`, also falls back to `xyz`.

Changing these values invalidates tokens for any service which verifies the
previous claims.
