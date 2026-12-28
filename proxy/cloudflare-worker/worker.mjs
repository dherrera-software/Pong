/**
 * Reverse proxy for Pong on GitHub Pages with security response headers.
 *
 * Route proxy-root requests to ORIGIN_URL + ORIGIN_BASE_PATH.
 * ORIGIN_URL defaults to https://dherrera-software.github.io
 * ORIGIN_BASE_PATH defaults to /Pong
 */

const DEFAULT_ORIGIN_URL = 'https://dherrera-software.github.io';
const DEFAULT_ORIGIN_BASE_PATH = '/Pong';
const STRICT_CSP =
  "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data: blob:; " +
  "media-src 'self' blob:; font-src 'self'; connect-src 'self' ws: wss:; object-src 'none'; " +
  "base-uri 'self'; form-action 'none'; frame-ancestors 'none'";
const PERMISSIONS_POLICY = 'camera=(), microphone=(), geolocation=(), payment=(), usb=()';

const ALLOWED_METHODS = new Set(['GET', 'HEAD']);
const ALLOWED_REQUEST_HEADERS = [
  'accept',
  'accept-encoding',
  'accept-language',
  'cache-control',
  'if-modified-since',
  'if-none-match',
  'pragma',
  'range'
];
const STRIPPED_RESPONSE_HEADERS = [
  'connection',
  'keep-alive',
  'proxy-authenticate',
  'proxy-authorization',
  'te',
  'trailer',
  'transfer-encoding',
  'upgrade',
  'set-cookie',
  'access-control-allow-origin'
];
const REDIRECT_STATUSES = new Set([301, 302, 303, 307, 308]);
const NULL_BODY_STATUSES = new Set([204, 205, 304]);

function httpError(statusCode, message) {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
}

function trimSlashes(value) {
  return String(value).replace(/^\/+|\/+$/g, '');
}

function rawPathnameFromUrl(requestUrl) {
  const match = /^[a-zA-Z][a-zA-Z\d+\-.]*:\/\/[^/?#]*([^?#]*)/.exec(String(requestUrl));
  return match ? match[1] : '';
}

function safeDecode(value) {
  try {
    return decodeURIComponent(value);
  } catch {
    return null;
  }
}

function hasDotDotSegments(value) {
  if (!value) return false;
  if (value.split(/[\\/]+/).includes('..')) return true;
  const once = safeDecode(value);
  if (once && once.split(/[\\/]+/).includes('..')) return true;
  const twice = once ? safeDecode(once) : null;
  if (twice && twice.split(/[\\/]+/).includes('..')) return true;
  return false;
}

function hasBackslash(value) {
  if (!value) return false;
  if (value.includes('\\')) return true;
  const once = safeDecode(value);
  if (once && once.includes('\\')) return true;
  const twice = once ? safeDecode(once) : null;
  return Boolean(twice && twice.includes('\\'));
}

function hasNullByte(value) {
  if (!value) return false;
  if (value.includes('\0')) return true;
  const once = safeDecode(value);
  if (once && once.includes('\0')) return true;
  const twice = once ? safeDecode(once) : null;
  return Boolean(twice && twice.includes('\0'));
}

function applySecurityHeaders(headers) {
  // PENT-02
  headers.set('X-Frame-Options', 'DENY');
  headers.append('Content-Security-Policy', STRICT_CSP);

  // PENT-03
  headers.set('X-Content-Type-Options', 'nosniff');
  headers.set('Permissions-Policy', PERMISSIONS_POLICY);
  headers.set('Cross-Origin-Opener-Policy', 'same-origin');
  headers.set('Referrer-Policy', 'no-referrer');

  return headers;
}

function errorResponse(status, message, extraHeaders = {}) {
  const headers = applySecurityHeaders(new Headers({
    'Content-Type': 'text/plain; charset=utf-8',
    ...extraHeaders
  }));
  return new Response(message, { status, headers });
}

export function buildTargetUrl(requestUrl, env = {}) {
  const rawPathname = rawPathnameFromUrl(requestUrl);
  let incoming;
  try {
    incoming = new URL(requestUrl);
  } catch {
    throw httpError(400, 'Bad Request');
  }

  let decodedPathname;
  try {
    decodedPathname = decodeURIComponent(incoming.pathname);
  } catch {
    throw httpError(400, 'Bad Request');
  }

  if (hasNullByte(rawPathname) || hasNullByte(incoming.pathname) || hasNullByte(decodedPathname)) {
    throw httpError(400, 'Bad Request');
  }

  if (
    hasBackslash(rawPathname) ||
    hasBackslash(incoming.pathname) ||
    hasBackslash(decodedPathname) ||
    hasDotDotSegments(rawPathname) ||
    hasDotDotSegments(incoming.pathname) ||
    hasDotDotSegments(decodedPathname)
  ) {
    throw httpError(403, 'Forbidden');
  }

  const origin = new URL(env.ORIGIN_URL || DEFAULT_ORIGIN_URL);
  const originBase = trimSlashes(env.ORIGIN_BASE_PATH ?? DEFAULT_ORIGIN_BASE_PATH);
  const incomingPath = incoming.pathname.replace(/^\/+/, '');
  const trailingSlash = incoming.pathname.endsWith('/');

  let outgoingPath = '/' + [originBase, incomingPath].filter(Boolean).join('/');
  if (trailingSlash && !outgoingPath.endsWith('/')) outgoingPath += '/';

  const target = new URL(origin.origin);
  target.pathname = outgoingPath;
  target.search = incoming.search;
  target.hash = '';

  if (target.origin !== origin.origin) {
    throw httpError(403, 'Forbidden');
  }

  if (originBase) {
    const basePrefix = '/' + originBase;
    if (target.pathname !== basePrefix && !target.pathname.startsWith(basePrefix + '/')) {
      throw httpError(403, 'Forbidden');
    }
  }

  return target;
}

function rewriteRedirectLocation(locationHeader, target, originBase) {
  let resolved;
  try {
    resolved = new URL(locationHeader, target);
  } catch {
    return null;
  }

  if (resolved.origin !== target.origin) {
    return null;
  }

  let rewrittenPath = resolved.pathname;
  if (originBase) {
    const basePrefix = '/' + originBase;
    if (rewrittenPath === basePrefix) {
      rewrittenPath = '/';
    } else if (rewrittenPath.startsWith(basePrefix + '/')) {
      rewrittenPath = rewrittenPath.slice(basePrefix.length);
    } else {
      return null;
    }
  }

  return rewrittenPath + resolved.search + resolved.hash;
}

export async function handleRequest(request, env = {}, fetchImpl = fetch) {
  const method = request.method.toUpperCase();
  if (!ALLOWED_METHODS.has(method)) {
    return errorResponse(405, 'Method Not Allowed', { Allow: 'GET, HEAD' });
  }

  const target = buildTargetUrl(request.url, env);
  const originBase = trimSlashes(env.ORIGIN_BASE_PATH ?? DEFAULT_ORIGIN_BASE_PATH);

  // Forward only safe static-asset request headers (never Cookie, Authorization, or Host).
  const headers = new Headers();
  for (const name of ALLOWED_REQUEST_HEADERS) {
    const value = request.headers.get(name);
    if (value !== null) headers.set(name, value);
  }

  const originResponse = await fetchImpl(target, {
    method,
    headers,
    redirect: 'manual'
  });

  const responseHeaders = new Headers(originResponse.headers);
  for (const name of STRIPPED_RESPONSE_HEADERS) responseHeaders.delete(name);

  if (REDIRECT_STATUSES.has(originResponse.status)) {
    const location = responseHeaders.get('location');
    if (location !== null) {
      const rewritten = rewriteRedirectLocation(location, target, originBase);
      if (rewritten === null) {
        return errorResponse(502, 'Bad Gateway');
      }
      responseHeaders.set('location', rewritten);
    }
  }

  applySecurityHeaders(responseHeaders);

  const responseBody = NULL_BODY_STATUSES.has(originResponse.status) ? null : originResponse.body;

  return new Response(responseBody, {
    status: originResponse.status,
    statusText: originResponse.statusText,
    headers: responseHeaders
  });
}

export default {
  async fetch(request, env) {
    try {
      return await handleRequest(request, env);
    } catch (error) {
      const statusCode = typeof error?.statusCode === 'number' ? error.statusCode : 502;
      if (statusCode >= 500) {
        console.error('Proxy error:', error);
        return errorResponse(502, 'Bad Gateway');
      }
      return errorResponse(statusCode, error.message);
    }
  }
};
