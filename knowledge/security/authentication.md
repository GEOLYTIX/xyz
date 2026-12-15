---
type: Feature
title: Authentication
description: How the XYZ API identifies a user from a cookie, token, API key or authorization header, and how login providers (built-in, SAML, custom) set the cookie; use when changing login or adding a provider.
resource: ../../apps/xyz/mod/user/auth.js
tags: [security, authentication, cookie, token, saml, xyz]
status: draft
sources:
  - id: wiki
    resource: https://github.com/GEOLYTIX/xyz/wiki/Security/3fc379b7ada42dff57f19e9f28694868e5a17cac
    x-xyz-revision: 3fc379b7ada42dff57f19e9f28694868e5a17cac
  - id: custom
    resource: https://github.com/GEOLYTIX/xyz/wiki/Custom-Authentication/3fc379b7ada42dff57f19e9f28694868e5a17cac
    x-xyz-revision: 3fc379b7ada42dff57f19e9f28694868e5a17cac
  - id: auth
    resource: ../../apps/xyz/mod/user/auth.js
  - id: redirect
    resource: ../../apps/xyz/mod/user/redirect.js
  - id: middleware
    resource: ../../apps/xyz/mod/middleware/validateRequestAuth.js
  - id: authapp
    resource: ../../apps/auth/server.js
  - resource: ../../apps/auth/customAuth.js
  - resource: ../../apps/auth/providerRequestSignature.js
  - resource: ../../apps/saml/server.js
  - resource: ../../apps/xyz/mod/user/token.js
  - resource: ../../apps/xyz/mod/user/key.js
  - resource: ../../apps/xyz/mod/user/fromACL.js
  - resource: ../../apps/xyz/mod/user/cookie.js
  - resource: ../../apps/xyz/tests/mod/user/auth.test.mjs
  - resource: ../../apps/xyz/tests/mod/user/fromACL.test.mjs
  - resource: ../../apps/xyz/tests/mod/user/redirect.test.mjs
---
# Authentication

## Behaviour

Every request passes `validateRequestAuth`, which calls `auth` to find the
user.[^middleware] A request without a user is anonymous; on a `PRIVATE`
instance it is redirected to the login, `${DIR}${AUTH_PATH}/login`
(default `/api/user/login`).

`auth` takes the first of:[^auth]

1. An `Authorization` header: email and password checked against the ACL.
   The credentials split on the first `:`, so a password may contain one. A
   header request is not a login: it is not appended to the `access_log` and
   does not replace the `USER_SESSION` key, so a script with HTTP Basic
   credentials does not log the same user out of the browser. The user
   carries the stored key, so a token from `/api/user/token` passes the
   session check as a `token` param and as the cookie it is re-issued as; a
   key is only written if none is stored. Wrong passwords
   still count as failed attempts. A POST to `/api/user/login` is always a
   login, also when its credentials are sent in an `Authorization` header.
2. A `token` request param, else the cookie named after `TITLE`. The JWT is
   verified with `SECRET`. A token with an `api` claim is an API key, or the
   cookie issued for an API key request. Each request with it, as a param
   or as the cookie, is checked against the ACL: the key must match the
   stored key, and it is refused while the account is blocked, unverified
   or unapproved. The cookie issued for a key carries a digest of the key
   and expires after `COOKIE_TTL`. It is refused once the stored key has
   changed or been set to null. `/api/user/cookie` does not renew a key or
   its cookie as a session cookie; it clears it with a 401.
3. With `USER_SESSION`, the token's session must match the ACL, so a new
   login ends earlier sessions. Without it a cookie stays valid until it
   expires. When the session is checked against the ACL and the user has
   been removed, the cookie is cleared with a 401. A session already
   checked by the process is not looked up again, and without
   `USER_SESSION` there is no lookup, so deleting an ACL row is not an
   immediate revocation; see [Revocation](#revocation).

For a token or cookie user the roles are expanded: `europe.france` adds
`europe`, and every such user has `*`. A user from an `Authorization` header
(HTTP Basic credentials) is returned before this expansion and has only the
roles stored in the ACL. Users from a token or API key never have admin
rights. `/api/user/token` issues a token, 8 hours by default; `/api/user/key` an API key
for accounts with the `api` field set.

## Login providers

All providers hand a user to `mod/user/redirect.js`, which looks the email up
in the ACL for its roles, signs the JWT cookie and redirects.[^redirect] With
the `lookup` flag, as SAML and custom providers set it, the lookup appends
`<date>@<x-forwarded-for>` to the user's `access_log`, in the format of a
password login, so the user list and log view show SSO logins. The entry is
written before the blocked, verified and approved checks, so refused logins
are recorded too, and a forwarded address with unsafe characters is recorded
as `undefined`.

- **Built-in**: `/api/user/login`; see [user accounts](accounts.md).
- **SAML**: `apps/saml` mounts `/saml/login`, `/saml/acs`, `/saml/logout`,
  `/saml/logout/callback` and `/saml/metadata`; see the SAML variables in
  [environment](../environment/index.md). The SAML email must have an ACL
  record. `redirect.js` copies `admin` and `roles` from that record, so a
  SAML user is an admin when the ACL says so.
- **Custom**: `apps/auth` is a template provider with `/custom/login`,
  `/custom/verify` and `/custom/logout` routes; `AUTH_PATH` points the login
  links and the `PRIVATE` redirect at it.[^authapp]

Cookies use `COOKIE_PROPS`, by default
`Secure; HttpOnly; SameSite=Strict; Path=<DIR or />`, and live `COOKIE_TTL` seconds. A provider setting or revoking a cookie must
use the same properties.

## Revocation

Cookies, tokens and API keys are signed JWTs. Blocking or unapproving an
account stops its logins, cookie renewals and API key requests, but a
cookie or token issued before stays valid until it expires. Keep `COOKIE_TTL`
short. Requests with an API key, or with the cookie issued for it, are
refused as soon as the account is blocked, unverified or unapproved, or the
key is changed or set to null in the ACL. `USER_SESSION`
ends a user's earlier sessions when they log in again. Rotating `SECRET` or
`SECRET_KEY` invalidates every cookie, token and API key at once; do this when
an account must lose access immediately.

## Flow

`validateRequestAuth` → `user/auth.js` → `fromACL.js` (header) or
`jsonwebtoken` (token, cookie) → `checkParamToken`, `checkSession`.
Login: provider → `user/redirect.js` → `Set-Cookie` and 302.

## Where to change

- Token and session checks: `apps/xyz/mod/user/auth.js`.
- Cookie signing and claims: `redirect.js`, `cookie.js`, `jwtClaims.js`.
- A new provider: copy `apps/auth`, call `redirect` with
  `{ email, lookup: true }`.

## Tests

`apps/xyz/tests/mod/user/` covers auth, cookies, tokens, keys and redirects.

## Pitfalls

- `apps/auth` is a template. Its `/custom/verify` route signs in any ACL
  account by the posted username, without a password or other credential.
  It ships without a deployment config; replace the verification and add
  one, never deploy it unchanged. See its [README](../../apps/auth/README.md).
- `apps/auth/providerRequestSignature.js` verifies signed provider URLs but
  is not mounted by the default server; mount it where signed URLs are used.
- A deployment over plain HTTP must set `COOKIE_PROPS` without `Secure`.

[^middleware]: middleware/validateRequestAuth.js
[^auth]: user/auth.js
[^redirect]: user/redirect.js
[^authapp]: apps/auth/server.js
