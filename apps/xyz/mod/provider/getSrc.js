/**
## /provider/getSrc

The getSrc module resolves src references through a provider determined from the src prefix, eg. `file:`, `https:`, `cloudfront:`, or a signer provider from a SIGN_* xyzEnv key.

All source responses are cached in a module scope source map regardless of their provider. Promises are stored in the map before provider requests are awaited so concurrent requests for the same src share one request. The source map must be cleared when the workspace cache is rebuilt.

@requires /sign/file
@requires /utils/envReplace
@requires /utils/logger
@requires /utils/telemetry
@requires /provider/cloudfront
@requires /provider/file

@module /provider/getSrc
*/

import file_signer from '../sign/file.js';
import envReplace from '../utils/envReplace.js';
import logger from '../utils/logger.js';
import { srcAttribute, withSpan } from '../utils/telemetry.js';
import cloudfront from './cloudfront.js';
import file from './file.js';

const providers = {
  cloudfront: Cloudfront,
  file: File,
  https: Https,
};

// Assign XYZ signer provider for each SIGN_* key in xyzEnv.
for (const key in xyzEnv) {
  const PROVIDER = new RegExp(/^SIGN_(.*)/).exec(key)?.[1];
  if (PROVIDER === undefined) continue;
  providers[PROVIDER] = XYZ;
}

/**
Module scope source promise map. The map must be cleared when the workspace cache is rebuilt.
*/
const srcMap = new Map();

/**
Default for the PROVIDER_CONCURRENCY xyzEnv key.
*/
const PROVIDER_CONCURRENCY = 12;

/**
Default for the PROVIDER_TIMEOUT xyzEnv key in milliseconds.
*/
const PROVIDER_TIMEOUT = 30000;

/**
Module scope provider request slots. The number of active provider requests and the queue of requests waiting for a slot.
*/
const providerSlots = { active: 0, queue: [] };

/**
@function getSrc
@async

@description
The method will resolve a src reference through a provider determined from the src prefix, eg. `file:`, `https:`, `cloudfront:`, or a signer provider from a SIGN_* xyzEnv key.

An error is returned if the provider does not exist for the src prefix. The provider request is resolved into a string or JSON depending on the url ending.

@param {String|Object} params A src reference string or params object.
@property {String} [params.src] Source reference.
@property {Boolean} [params.cache] The source map is bypassed for a fresh provider response with cache being false.
@property {Object} [params.workspace] Workspace to recursively discover and cache sources in.

@returns {Promise<String|Object|Error>} Cloned source response.
*/
export async function getSrc(params) {
  if (typeof params === 'string') {
    params = { src: params };
  }

  if (typeof params?.src !== 'string') {
    return new Error('A src string is required to get a source.');
  }

  params.src = envReplace(params.src);

  if (!hasProvider(params.src)) {
    return new Error(`No provider found for src: ${params.src}`);
  }

  return withSpan(
    'getSrc',
    {
      'xyz.src': srcAttribute(params.src),
      'xyz.src.cache_hit': srcMap.has(params.src),
    },
    () => getSrcResponse(params.src),
  );
}

/**
@function hasProvider

@description
Checks whether a provider exists for the prefix of a src reference, eg. `file:`, `https:`, `cloudfront:`, or a signer provider from a SIGN_* xyzEnv key. Environment variables in the src are substituted before the prefix is checked.

@param {String} src Source reference.
@returns {Boolean} Whether a provider exists for the src prefix.
*/
export function hasProvider(src) {
  if (typeof src !== 'string') return false;

  return Object.hasOwn(providers, envReplace(src).split(':')[0]);
}

/**
@function getSrcResponse
@async

@description
Resolves the source response from the source map. Object responses are cloned to prevent the cached response being modified.

@param {String} src Resolved source reference.
@returns {Promise<String|Object|Error>} Cloned source response.
*/
async function getSrcResponse(src) {
  let response = await getSrcPromise(src);

  if (response instanceof Error) {
    return response;
  }

  if (response === undefined) {
    return new Error(`Unable to load src: ${src}`);
  }

  if (typeof response === 'object') {
    response = structuredClone(response);
  }

  return response;
}

/**
@function clearSrcMap
@description
Clears the module scope source map. The source map must be cleared when the workspace cache is rebuilt.
*/
export function clearSrcMap() {
  srcMap.clear();
}

/**
@function cacheSources
@async

@description
Recursively discovers src properties in a workspace and in fetched responses. Every source promise in a breadth is inserted into the source map before responses are inspected, so duplicate and concurrent references share one request.

All sources are fetched and inspected regardless of their provider. Sources nested in a source response, eg. a template src in a template, are discovered by inspecting the response.

Objects with the srcLoaded flag have their source response assembled in the cached workspace and their src is not read.

The number of sources, the breadth depth of nested sources, and errors are assigned to the cacheSources span.

@param {Object} workspace
@returns {Promise<Array<String>>} Array of error messages for failed source requests.
*/
export function cacheSources(workspace) {
  return withSpan('cacheSources', {}, (span) =>
    cacheWorkspaceSources(workspace, span),
  );
}

/**
@function cacheWorkspaceSources
@async

@description
Discovers and caches the workspace sources breadth by breadth as described in the cacheSources method.

@param {Object} workspace
@param {Span} span The cacheSources span.
@returns {Promise<Array<String>>} Array of error messages for failed source requests.
*/
async function cacheWorkspaceSources(workspace, span) {
  workspace.errors ??= new Set();
  const inspectedSrcs = new Set();
  const inspectedObjects = new WeakSet();
  let queue = [workspace];
  let depth = 0;

  while (queue.length) {
    depth++;

    const sources = new Set();

    queue.forEach((value) => collectSrcs(value, sources, inspectedObjects));

    const promises = [];

    for (let src of Array.from(sources)) {
      src = envReplace(src);
      if (inspectedSrcs.has(src)) continue;
      inspectedSrcs.add(src);
      // Calling getSrcPromise for the whole breadth starts every new request before any response is awaited.
      const promise = getSrcPromise(src);
      promises.push([src, promise]);
    }

    queue = [];

    for (const [src, responsePromise] of promises) {
      const response = await responsePromise;

      if (response instanceof Error || response === undefined) {
        const message = response?.message || `Unable to load src: ${src}`;
        workspace.errors.add(`${src}: ${message}`);
        continue;
      }

      queue.push(response);
    }
  }

  span.setAttributes({
    'xyz.src.count': inspectedSrcs.size,
    'xyz.src.depth': depth,
    'xyz.src.errors': workspace.errors.size,
  });

  return Array.from(workspace.errors);
}

/**
@function getSrcPromise
@description
Retrieves the source promise for the given src. If the source promise does not exist, it is created with the provider determined from the resolved src prefix.

Environment variables in the src are only substituted on a map miss. A src with environment variables is stored as an alias for the resolved src promise so envReplace runs once per unique src string.

@param {String} src Source identifier.
@returns {Promise<Object|Error>} Source response promise.
*/
function getSrcPromise(src) {
  let responsePromise = srcMap.get(src);

  if (responsePromise) return responsePromise;

  responsePromise = providerPromise(src).then((response) => {
    // Delete the src from the map if the provider request fails so a subsequent request will retry the provider.
    if (response instanceof Error) srcMap.delete(src);
    return response;
  });

  srcMap.set(src, responsePromise);

  return responsePromise;
}

/**
@function providerPromise
@description
Creates a provider request promise for a resolved src. Provider errors are resolved rather than thrown.

The provider request is traced in a src.provider span. The span is a child of the span which requested the src first. Concurrent requests for the same src share the provider request and span.

The provider is called with an abort signal which times out after the PROVIDER_TIMEOUT. The fetch based providers pass the signal to fetch, so a source host which accepts the connection but does not respond releases the provider slot after the timeout instead of blocking every waiting request. The aborted request resolves to an Error.

@param {String} resolvedSrc Resolved source reference.
@returns {Promise<String|Object|Error>} Provider response promise.
*/
function providerPromise(resolvedSrc) {
  const method = resolvedSrc.split(':')[0];

  if (!Object.hasOwn(providers, method)) {
    return Promise.resolve(
      new Error(`Unknown getSrc provider: ${resolvedSrc}`),
    );
  }

  return withProviderSlot(() =>
    withSpan(
      'src.provider',
      {
        'xyz.src': srcAttribute(resolvedSrc),
        'xyz.src.provider': method,
      },
      async (span) => {
        const response = await providers[method](
          resolvedSrc,
          AbortSignal.timeout(providerTimeout()),
        );

        span.setAttribute('xyz.src.type', typeof response);

        if (typeof response === 'string') {
          span.setAttribute('xyz.src.length', response.length);
        }

        return response;
      },
    ),
  ).catch((err) => err);
}

/**
@function providerConcurrency

@description
Returns the maximum number of concurrent provider requests from the PROVIDER_CONCURRENCY xyzEnv key. The default is used if the PROVIDER_CONCURRENCY is not a positive integer.

@returns {Number} Maximum number of concurrent provider requests.
*/
function providerConcurrency() {
  const concurrency = Number(xyzEnv.PROVIDER_CONCURRENCY);

  return Number.isInteger(concurrency) && concurrency > 0
    ? concurrency
    : PROVIDER_CONCURRENCY;
}

/**
@function providerTimeout

@description
Returns the time in milliseconds after which a provider request is aborted from the PROVIDER_TIMEOUT xyzEnv key. The default is used if the PROVIDER_TIMEOUT is not a positive integer.

@returns {Number} Provider request timeout in milliseconds.
*/
function providerTimeout() {
  const timeout = Number(xyzEnv.PROVIDER_TIMEOUT);

  return Number.isInteger(timeout) && timeout > 0 ? timeout : PROVIDER_TIMEOUT;
}

/**
@function withProviderSlot
@async

@description
Calls the request function once a provider request slot is available. Locales, nested locales and layers are composed concurrently, and the cacheSources method requests a whole breadth of sources at once. The slots limit the number of concurrent provider requests to the PROVIDER_CONCURRENCY. Requests wait for a slot in the order they were made.

A provider request does not wait for another source, so a request which holds a slot always releases it. A fetch based provider request is aborted after the PROVIDER_TIMEOUT, so a source host which does not respond holds a slot for no longer than the timeout.

@param {Function} request Function which returns the provider request promise.
@returns {Promise} The provider request promise.
*/
async function withProviderSlot(request) {
  if (providerSlots.active < providerConcurrency()) {
    providerSlots.active++;
  } else {
    // The slot is handed over by the request which releases it.
    await new Promise((resolve) => providerSlots.queue.push(resolve));
  }

  try {
    return await request();
  } finally {
    const next = providerSlots.queue.shift();

    if (next) {
      next();
    } else {
      providerSlots.active--;
    }
  }
}

/**
@function collectSrcs
@description
Recursively collects src properties from the value object and adds them to the sources Set. Inspected objects are tracked in the inspectedObjects WeakSet to avoid infinite recursion.

The src of an object with the srcLoaded flag is not collected.

@param {Object} value
@param {Set} sources
@param {WeakSet} inspectedObjects
@returns {void}
*/
function collectSrcs(value, sources, inspectedObjects) {
  if (!value || typeof value !== 'object') return;
  if (inspectedObjects.has(value)) return;
  inspectedObjects.add(value);

  if (typeof value.src === 'string' && !value.srcLoaded) {
    sources.add(value.src);
  }

  for (const item of Object.values(value)) {
    collectSrcs(item, sources, inspectedObjects);
  }
}

/**
@function Cloudfront
@async

@description
The method will extract a cloudfront URL from the ref param string.

The fetch request will be created from the cloudfront provider module with the cloudfront url.

@param {string} ref Cloudfront resource reference.
@param {AbortSignal} [signal] Aborts the fetch request.

@returns {Promise<String|JSON|Error>} The fetch is resolved into either a string or JSON depending on the url ending.
*/
async function Cloudfront(ref, signal) {
  if (!xyzEnv.KEY_CLOUDFRONT) {
    return new Error('Cloudfront key is missing');
  }

  const url = ref.split(':')[1];

  return await cloudfront(url, { signal });
}

/**
@function File
@async

@description
The method will extract a file path from the ref param string.

The fetch request will be created from the file provider module with the file path.

@param {string} ref File resource reference.

@returns {Promise<String|JSON|Error>} The fetch is resolved into either a string or JSON depending on the url ending.
*/
function File(ref) {
  const src = ref.split(':')[1];

  return file(src);
}

/**
@function Https
@async

@description
The method will extract a https URL from the ref param string.

The fetch request will be created with the https url.

@param {string} ref Https resource reference.
@param {AbortSignal} [signal] Aborts the fetch request.

@returns {Promise<String|JSON|Error>} The fetch is resolved into either a string or JSON depending on the url ending.
*/
async function Https(url, signal) {
  try {
    const response = await fetch(url, { signal });

    logger(`${response.status} - ${response.url}`, 'fetch');

    if (url.match(/\.json$/i)) {
      return await response.json();
    }

    return await response.text();
  } catch (err) {
    console.error(err);
    return err;
  }
}

/**
@function XYZ
@async

@description
The method splits the reference string into a params object for the XYZ file signer.

@param {string} ref Reference for the XYZ signer.
@param {AbortSignal} [signal] Aborts the fetch request.

@returns {Promise<String|JSON|Error>} The fetch is resolved into either a string or JSON depending on the url ending.
*/
async function XYZ(ref, signal) {
  const params = {
    signing_key: ref.split(':')[0],
    url: ref.split(':')[1],
  };

  const signedUrl = file_signer({ params });

  // Different content types require different request headers. These will get assigned based on the file ending.
  const fileType = signedUrl.split('.').at(-1);
  const contentTypes = {
    json: 'application/json',
    html: 'text/html',
    js: 'text/javascript',
  };
  const contentType = contentTypes[fileType] || 'text/plain';

  const timestamp = Date.now();

  const response = await fetch(signedUrl, {
    headers: {
      'Content-Type': contentType,
    },
    signal,
  });

  logger(
    `${Date.now() - timestamp}: ${response.ok} - ${params.signing_key}/${params.url}`,
    'xyzfetch',
  );

  if (!response.ok) {
    return new Error(`Failed to fetch`);
  }

  const content =
    fileType === 'json' ? await response.json() : await response.text();

  return content;
}
