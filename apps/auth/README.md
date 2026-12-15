# Custom Auth App (template)

The auth app is a template for a custom authentication provider. It imports the XYZ app server and mounts `/custom/login`, `/custom/verify` and `/custom/logout` routes.

## Do not deploy the template unchanged

`/custom/verify` signs in any ACL account by the posted username. It does not check a password or any other credential. It only shows how a provider hands a user to the XYZ `redirect` module:

```js
redirect(req, res, { email, lookup: true });
```

Replace `custom_verify` in `customAuth.js` with a check against your identity provider before the app is deployed anywhere reachable by users.

The app ships without a deployment config, so it can not be deployed by accident. Add your own once the verification has been replaced, eg. a `vercel.json` like [apps/saml/vercel.json](../saml/vercel.json). See [Deploy to Vercel](../../knowledge/deployment/vercel.md).

`providerRequestSignature.js` verifies signed provider URLs, but the template server does not mount it. Mount it where signed URLs are used.

## Development

From the repository root, start the auth dev server with:

```bash
pnpm dev:auth
```

A `PRIVATE` instance must set `AUTH_PATH` to redirect unauthenticated requests to the custom login:

```env
AUTH_PATH=/custom
```

See [Authentication](../../knowledge/security/authentication.md) for the login flow.
