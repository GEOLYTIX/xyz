/**
## /utils/processEnv

The processEnv module parses environment variables, sets defaults, and assigns an object with variable properties as globalThis.xyzEnv.

Varlock is optional. The module hydrates the environment from varlock when a frozen .varlock.blob or a `varlock run` parent process provides one, and otherwise falls back to the environment variables the process was launched with.

Sensitive variables must be declared in an .env.schema file in the root directory when varlock is used.

Non sensitive environment variables such as a local workspace may be provided in the root env file.

It is highly recommended to use a secret manager to store sensitive environment variable values such as database connection strings.

Please refer to the documentation and examples in the /varlock root directory for information.

@requires node:fs
@requires node:path
@requires node:url
@requires varlock Environment configuration loading
*/

import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  internal,
  patchGlobalConsole,
  patchGlobalResponse,
  patchGlobalServerResponse,
} from 'varlock';
import { decryptEnvBlobSync, isEncryptedBlob } from 'varlock/encrypt-env';

if (process.env.VERCEL) {
  // Vercel deployments may hydrate the environment from the frozen blob written by utils/freeze-env.js before the deployment.
  // No schema, plugin, or secret resolution happens at runtime.
  // The blob is optional. Without it the process uses the environment variables configured in the Vercel project.
  const frozenEnvPath = new URL('../../../../.varlock.blob', import.meta.url);

  if (existsSync(frozenEnvPath)) {
    let frozenEnv = readFileSync(frozenEnvPath, 'utf8');

    if (isEncryptedBlob(frozenEnv)) {
      // A blob which cannot be decrypted is a misconfiguration rather than an opt out of varlock.
      if (!process.env._VARLOCK_ENV_KEY) {
        throw new Error(
          '.varlock.blob is encrypted but _VARLOCK_ENV_KEY is not set in the process environment.',
        );
      }
      frozenEnv = decryptEnvBlobSync(frozenEnv, process.env._VARLOCK_ENV_KEY);
    }

    process.env.__VARLOCK_ENV = frozenEnv;
  }
}

// Varlock is optional. allowFail prevents initVarlockEnv from throwing when there is nothing to hydrate,
// eg. a deployment without a frozen blob or a process not launched through `varlock run`.
// The process then falls back to the environment variables it was launched with.
internal.initVarlockEnv({ allowFail: true });

// Match varlock/auto-load runtime behavior; redact sensitive values from console output and prevent leaks in HTTP responses.
patchGlobalConsole();
patchGlobalServerResponse();
patchGlobalResponse();

/**
@global
@typedef {Object} xyzEnv
The process.ENV object holds configuration provided to the node process from the launch environment. The environment configuration allows the provision of keys and secrets which must not be accessible from the client. All xyzEnv properties are limited to string type.
@property {String} [DIR=''] The XYZ API path which concatenated with the domain for all requests.
@property {String} [DBS_=''] DBS_* values are the connections used to establish connections to pg servers with the [dbs]{@link module:/utils/dbs} module.
@property {String} [PORT='3000'] The port on which the express app listens to for requests.
@property {Integer} [COOKIE_TTL=36000] The Time To Live for all cookies issued by the XYZ API.
@property {String} [TITLE='GEOLYTIX | XYZ'] The TITLE value is used to identify cookies and is provided to as a param to Application View templates.
@property {String} [LOGS] The LOGS string will split on comma to determine which requests send to the [LOGGER]{@link module:/utils/logger} module will be logged.
@property {String} [LOGGER] Required to configure the [LOGGER]{@link module:/utils/logger} module for a remote out.
@property {String} [RATE_LIMIT=1000] Maximum requests per window in the [express]{@link module:express} module
@property {String} [RATE_LIMIT_WINDOW=60000] Time window in ms in the [express]{@link module:express} module
@property {String} [CORS_ORIGINS] Comma separated list of origins, or `*` for any origin, which are allowed cross-origin access to the XYZ API and public files by the [cors]{@link module:/middleware/cors} middleware. Credentials are not allowed. Cross-origin requests are anonymous unless they explicitly provide a token.
@property {String} [PRIVATE] All requests to XYZ API require authentication. The PRIVATE value represents the ACL connection.
@property {String} [PUBLIC] General requests to XYZ API do require authentication. The PUBLIC value represents an ACL connection for optional authentication.
@property {String} [SECRET] A secret string is required to sign and [validate JWT]{@link module:/user/auth}.
@property {String} [SECRET_ALGORITHM] The algorithm used to sign and validate token. Defaults to HS256.
@property {String} [SECRET_KEY] A PEM private key for token signatures and validation, given inline or as the path of a key file in the root directory.
@property {String} [USER_SESSION] The [auth module]{@link module:/user/auth} will store and check a session key if the USER_SESSION xyzEnv is not undefined.
@property {String} [AUTH_EXPIRY] The [user/fromACL module]{@link module:/user/fromACL} can expiry user authorization if the AUTH_EXPIRY xyzEnv is configured.
@property {String} [FAILED_ATTEMPTS='3'] The [user/fromACL module]{@link module:/user/fromACL} will expire user validation if failed login attempts exceed the FAILED_ATTEMPTS value.
@property {String} [PASSWORD_REGEXP='(?=.*?[A-Z])(?=.*?[a-z])(?=.*?[0-9])^.{12,}$'] The [user/register module]{@link module:/user/register} will apply PASSWORD_REGEXP value to check the complexity of provided user passwords.
@property {String} [LOCATION_WRITES] The [query module]{@link module:/query} sends a 403 for location writes and sql_table_insert requests which are not authorized by the layer config. Set LOCATION_WRITES=legacy to log a warning and execute these writes, as before v5.1.0. The legacy mode does not restore the replacement of a json field which is only editable through json_key entries. Keys which are not editable are dropped from such a field without a warning.
@property {String} [INLINE_QUERY_TEMPLATES] The [query module]{@link module:/query} sends a 403 for an inline query template which is not referenced in the layer or locale composed for the requesting user. Set INLINE_QUERY_TEMPLATES=legacy to log a warning and execute such a query, as before v5.1.3. The legacy mode will be removed in v5.2.
@property {String} [STATEMENT_TIMEOUT='10000'] The [utils/dbs module]{@link module:/utils/dbs} will apply the STATEMENT_TIMEOUT in milliseconds to queries whose template does not define a statement_timeout.
@property {String} [RETRY_LIMIT='3'] The [utils/dbs module]{@link module:/utils/dbs} will apply the RETRY_LIMIT to the query.client.
@property {String} [WORKSPACE_AGE] The [workspace/cache module]{@link module:/mod/workspace/cache} flashes the workspace cache after the WORKSPACE_AGE is reached.
@property {String} [PROVIDER_CONCURRENCY='12'] The [provider/getSrc module]{@link module:/provider/getSrc} limits the number of concurrent source provider requests to the PROVIDER_CONCURRENCY.
@property {String} [PROVIDER_TIMEOUT='30000'] The [provider/getSrc module]{@link module:/provider/getSrc} aborts a fetch based source provider request after the PROVIDER_TIMEOUT in milliseconds, so a source host which does not respond releases its provider request slot.
@property {String} [CUSTOM_TEMPLATES] The [workspace/cache module]{@link module:/mod/workspace/cache} caches templates defined as a src in the CUSTOM_TEMPLATES xyzEnv.
@property {String} [TRANSPORT_EMAIL] The email used to send emails in the [utils/mailer module]{@link module:/utils/mailer} module.
@property {String} [TRANSPORT_PASSWORD] The password used to authenticate in the [utils/mailer module]{@link module:/utils/mailer} module.
@property {String} [USER_DOMAINS] The [user/register module]{@link module:/user/register} will limit the registration to user emails for domains provided in the comma seperated USER_DOMAINS xyzEnv.
@property {String} [SRC_] SRC_* values will replace the key wildcard [*] in the stringified workspace.
@property {String} [KEY_CLOUDFRONT] A key [*.pem] file matching the KEY_CLOUDFRONT value is required for authentication requests in the [cloudfront]{@link module:/provider/cloudfront} provider module.
@property {String} [AWS_S3_CLIENT] A AWS_S3_CLIENT xyzEnv is required to sign requests with the [s3]{@link module:/sign/s3} signer module.
@property {String} [CLOUDINARY_URL] A CLOUDINARY_URL xyzEnv is required to sign requests with the [cloudinary]{@link module:/sign/cloudinary} signer module.
@property {String} [SAML_ACS] Assertion Consumer Service URL where SAML responses are received
@property {String} [SAML_SSO] Single Sign-On URL of the Identity Provider
@property {String} [SAML_SLO] Single Logout URL for terminating sessions
@property {String} [SAML_ENTITY_ID] Service Provider Entity ID (your application identifier)
@property {String} [SAML_IDP_CRT] Path to IdP certificate file for validation
@property {String} [SAML_SP_CRT] Base name for SP certificate pair files
@property {String} [SAML_WANT_ASSERTIONS_SIGNED] Require signed assertions (true/false)
@property {String} [SAML_AUTHN_RESPONSE_SIGNED] Require signed responses (true/false)
@property {String} [SAML_SIGNATURE_ALGORITHM] Algorithm for signing (e.g., 'sha256')
@property {String} [SAML_IDENTIFIER_FORMAT] Format for name identifiers
@property {String} [SAML_ACCEPTED_CLOCK_SKEW=60000] Allowed clock difference in ms for the assertion NotBefore/NotOnOrAfter checks. Negative or non-integer values fall back to 60000; the checks cannot be disabled.
@property {String} [SAML_PROVIDER_NAME] Display name for your service
@property {String} [SLO_CALLBACK] URL for handling logout callbacks
@property {Boolean} [LEGACY_ROLES] Enable legacy role checks
@property {String} [JWT_TYPE='session'] The typ (type) claim which declares the category of the token. Will be assigned to the payload, not the header, of signed user session tokens in the [jwtClaims module]{@link module:/user/jwtClaims}. The default also applies to an empty value. The values `token` and `api` are reserved for user tokens and API keys; processEnv warns if JWT_TYPE is set to either, as session cookies could then not be told apart from them.
@property {String} [JWT_ISSUER='xyz'] The iss (issuer) claim in a JSON Web Token (JWT) is a case-sensitive string or URI that identifies the principal or authorization server that created and signed the token. Will be assigned in the [jwtClaims module]{@link module:/user/jwtClaims}. The default also applies to an empty value.
@property {String} [JWT_AUDIENCE='xyz'] The aud (audience) claim in a JSON Web Token (JWT) identifies the specific recipient or resource server that the token is intended for. The string property will be split on commas into an array of audiences. Whitespace around each audience is trimmed and empty audiences are dropped. Will be assigned in the [jwtClaims module]{@link module:/user/jwtClaims}. The default also applies to an empty value, or a value without any audience, eg. `,`.
@property {String} [OTEL_EXPORTER_OTLP_ENDPOINT] Enables tracing in the [telemetry module]{@link module:/utils/telemetry} with spans exported to the OTLP/HTTP collector endpoint, eg. http://localhost:4318. See the [OTLP exporter configuration]{@link https://opentelemetry.io/docs/languages/sdk-configuration/otlp-exporter/}.
@property {String} [OTEL_EXPORTER_OTLP_TRACES_ENDPOINT] Enables tracing in the [telemetry module]{@link module:/utils/telemetry} with a traces specific OTLP/HTTP endpoint which takes precedence over the OTEL_EXPORTER_OTLP_ENDPOINT.
@property {String} [OTEL_EXPORTER_OTLP_HEADERS] Comma separated key=value headers sent with OTLP export requests, eg. an authorization header for a hosted collector.
@property {String} [OTEL_TRACES_EXPORTER] The exporter for the [telemetry module]{@link module:/utils/telemetry}. Supported values are otlp, console, html, and none. The html exporter only writes the OTEL_CONSOLE_HTML report, which defaults to .traces/local.html, without logging to the console. Defaults to otlp if an OTLP endpoint is configured.
@property {String} [OTEL_CONSOLE_MIN_DURATION] Requests shorter than the duration in milliseconds are not logged with the console exporter of the [telemetry module]{@link module:/utils/telemetry}. Specific to XYZ, not an OpenTelemetry SDK variable.
@property {String} [OTEL_CONSOLE_HTML] Path relative to the workspace root, eg. .traces/local.html, of an HTML report with the most recent traces logged by the console exporter of the [telemetry module]{@link module:/utils/telemetry}. Ignored in a Vercel deployment. Specific to XYZ, not an OpenTelemetry SDK variable.
@property {String} [OTEL_SERVICE_NAME='xyz'] The service.name resource attribute assigned to spans from the [telemetry module]{@link module:/utils/telemetry}.
@property {String} [OTEL_RESOURCE_ATTRIBUTES] Comma separated key=value resource attributes which take precedence over the process metadata assigned by the [telemetry module]{@link module:/utils/telemetry}.
@property {String} [OTEL_TRACES_SAMPLER] The trace sampler, eg. parentbased_traceidratio. All traces are sampled by default.
@property {String} [OTEL_TRACES_SAMPLER_ARG] The sampler argument, eg. 0.1 to sample 10% of traces with a traceidratio sampler.
@property {String} [OTEL_SDK_DISABLED] Disables tracing in the [telemetry module]{@link module:/utils/telemetry} if true, regardless of the configured exporter. See the [SDK configuration]{@link https://opentelemetry.io/docs/languages/sdk-configuration/} for all OTEL_* variables.
*/

const defaults = {
  COOKIE_TTL: 36000,
  DIR: '',
  FAILED_ATTEMPTS: 3,
  PORT: 3000,
  RATE_LIMIT: 1000,
  RATE_LIMIT_WINDOW: 60 * 1000,
  RETRY_LIMIT: 3,
  SECRET_ALGORITHM: 'HS256',
  STATEMENT_TIMEOUT: 10000,
  TITLE: 'GEOLYTIX | XYZ',
  TRANSPORT_PORT: 587,
  TRANSPORT_TLS: false,
  WORKSPACE_AGE: 3600000, // 1 hour
  FILE_RESOURCES: 'resources',
};

// Resolve bundled assets from the workspace root when XYZ_CWD is not set.
const workspaceRoot = fileURLToPath(new URL('../../../../', import.meta.url));
const rootDir = process.env.XYZ_CWD || workspaceRoot;

if (process.env.SECRET_KEY) {
  // A secret manager holds the PEM itself; a local setup points at a key file.
  // Leading whitespace from a pasted secret must not send the PEM down the file path branch.
  const SECRET_KEY = process.env.SECRET_KEY.trimStart();

  const SECRET = SECRET_KEY.startsWith('-----BEGIN')
    ? SECRET_KEY
    : String(readFileSync(resolve(rootDir, SECRET_KEY)));

  process.env.SECRET = SECRET;
  process.env.SECRET_ALGORITHM ||= 'RS256';
}
//Check to ensure auth_path and dir are valid.
pathCheck('DIR');
pathCheck('AUTH_PATH');

// Ensure Paths start with a slash and do not end with a slash
function pathCheck(key) {
  if (!process.env[key]) return;

  process.env[key] = process.env[key].startsWith('/')
    ? process.env[key]
    : `/${process.env[key]}`;
  process.env[key] = process.env[key].endsWith('/')
    ? process.env[key].slice(0, -1)
    : process.env[key];
}

// Varlock injects schema-declared keys without a value as empty strings, so the fallbacks must also apply on empty values, not just undefined.
process.env.COOKIE_TTL ||= defaults.COOKIE_TTL;
process.env.DIR ||= defaults.DIR;
process.env.COOKIE_PROPS ??= `Secure; HttpOnly; SameSite=Strict; Path=${process.env.DIR || '/'}`;
// Session JWT claims — defaults name this deployment "xyz"; a service
// verifying against a fixed name needs JWT_ISSUER/JWT_AUDIENCE set to match.
process.env.JWT_TYPE ||= 'session';
// The token and key modules sign user tokens and API keys with these types.
if (['token', 'api'].includes(process.env.JWT_TYPE)) {
  console.warn(
    `JWT_TYPE '${process.env.JWT_TYPE}' is reserved for user tokens and API keys. Session cookies can not be told apart from them.`,
  );
}
process.env.JWT_ISSUER ||= 'xyz';
// Trim the comma separated audiences and drop empty ones, so a list without audiences, eg. ',', also falls back to the default.
process.env.JWT_AUDIENCE = (process.env.JWT_AUDIENCE ?? '')
  .split(',')
  .map((aud) => aud.trim())
  .filter(Boolean)
  .join(',');
process.env.JWT_AUDIENCE ||= 'xyz';
process.env.FAILED_ATTEMPTS ||= defaults.FAILED_ATTEMPTS;
process.env.PORT ||= defaults.PORT;
process.env.RATE_LIMIT_WINDOW ||= defaults.RATE_LIMIT_WINDOW;
process.env.RATE_LIMIT ||= defaults.RATE_LIMIT;
process.env.RETRY_LIMIT ||= defaults.RETRY_LIMIT;
process.env.SECRET_ALGORITHM ||= defaults.SECRET_ALGORITHM;
process.env.STATEMENT_TIMEOUT ||= defaults.STATEMENT_TIMEOUT;
process.env.TITLE ||= defaults.TITLE;
process.env.TRANSPORT_PORT ||= defaults.TRANSPORT_PORT;
process.env.TRANSPORT_TLS ||= defaults.TRANSPORT_TLS;
process.env.WORKSPACE_AGE ||= defaults.WORKSPACE_AGE;
process.env.FILE_RESOURCES ||= defaults.FILE_RESOURCES;

const xyzEnv = {
  COOKIE_TTL: Number.parseInt(process.env.COOKIE_TTL),
  DIR: process.env.DIR,
  FAILED_ATTEMPTS: process.env.FAILED_ATTEMPTS,
  PORT: Number.parseInt(process.env.PORT),
  RATE_LIMIT: process.env.RATE_LIMIT,
  RATE_LIMIT_WINDOW: process.env.RATE_LIMIT_WINDOW,
  RETRY_LIMIT: process.env.RETRY_LIMIT,
  STATEMENT_TIMEOUT: process.env.STATEMENT_TIMEOUT,
  TITLE: process.env.TITLE,
  TRANSPORT_PORT: Number.parseInt(process.env.TRANSPORT_PORT),
  TRANSPORT_TLS: process.env.TRANSPORT_TLS,
  WORKSPACE_AGE: process.env.WORKSPACE_AGE,
  WALLET: {},
  XYZ_CWD: rootDir,
};

for (const [key, value] of Object.entries(process.env)) {
  if (Object.hasOwn(xyzEnv, key)) continue;
  xyzEnv[key] = value;
  addKeyToWallet(key);
}

// Add SIGN_* key files as string to the xyzEnv.WALLET
function addKeyToWallet(variable) {
  const KEY = new RegExp(/^SIGN_(.*)/).exec(variable)?.[1];
  if (KEY === undefined) return;
  try {
    xyzEnv.WALLET[KEY] = String(readFileSync(resolve(rootDir, `${KEY}.pem`)));
  } catch (error) {
    console.error(`File Signer: ${error.toString()}`);
  }
}

// Freeze to prevent modifications
Object.freeze(xyzEnv);

globalThis.xyzEnv ??= xyzEnv;
