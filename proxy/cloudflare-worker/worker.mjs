/**
 * Reverse proxy for Pong on GitHub Pages with security response headers.
 *
 * Route proxy-root requests to ORIGIN_URL + ORIGIN_BASE_PATH.
 * ORIGIN_URL defaults to https://dherrera-software.github.io
 * ORIGIN_BASE_PATH defaults to /Pong
 */

const DEFAULT_ORIGIN_URL = 'https://dherrera-software.github.io';
const DEFAULT_ORIGIN_BASE_PATH = '/Pong';
const FRAME_ANCESTORS_NONE = "frame-ancestors 'none'";
const PERMISSIONS_POLICY = 'camera=(), microphone=(), geolocation=(), payment=(), usb=()';
const HOP_BY_HOP_HEADERS = [
  'connection',
  'keep-alive',
  'proxy-authenticate',
  'proxy-authorization',
  'te',
  'trailer',
  'transfer-encoding',
  'upgrade'
];
const NULL_BODY_STATUSES = new Set([204, 205, 304]);

function trimSlashes(value) {
  return String(value).replace(/^\/+|\/+$/g, '');
}

function applySecurityHeaders(headers) {
  // PENT-02
  headers.set('X-Frame-Options', 'DENY');
  headers.append('Content-Security-Policy', FRAME_ANCESTORS_NONE);

  // PENT-03
  headers.set('X-Content-Type-Options', 'nosniff');
  headers.set('Permissions-Policy', PERMISSIONS_POLICY);
  headers.set('Cross-Origin-Opener-Policy', 'same-origin');
  headers.set('Referrer-Policy', 'no-referrer');

  return headers;
}

export function buildTargetUrl(requestUrl, env = {}) {
  const incoming = new URL(requestUrl);
  const target = new URL(env.ORIGIN_URL || DEFAULT_ORIGIN_URL);
  const originBase = trimSlashes(env.ORIGIN_BASE_PATH ?? DEFAULT_ORIGIN_BASE_PATH);
  const incomingPath = incoming.pathname.replace(/^\/+/, '');
  const trailingSlash = incoming.pathname.endsWith('/');

  let outgoingPath = '/' + [originBase, incomingPath].filter(Boolean).join('/');
  if (trailingSlash && !outgoingPath.endsWith('/')) outgoingPath += '/';

  target.pathname = outgoingPath;
  target.search = incoming.search;
  target.hash = '';
  return target;
}

export async function handleRequest(request, env = {}, fetchImpl = fetch) {
  const incoming = new URL(request.url);
  const target = buildTargetUrl(request.url, env);
  const headers = new Headers(request.headers);

  for (const name of HOP_BY_HOP_HEADERS) headers.delete(name);
  headers.set('x-forwarded-host', incoming.host);
  headers.set('x-forwarded-proto', incoming.protocol.replace(/:$/, ''));

  const method = request.method.toUpperCase();
  const hasBody = method !== 'GET' && method !== 'HEAD' && request.body !== null;
  const body = hasBody ? request.body : undefined;
  const init = {
    method,
    headers,
    body,
    redirect: 'follow'
  };

  if (body !== undefined) init.duplex = 'half';

  const originResponse = await fetchImpl(target, init);
  const responseHeaders = new Headers(originResponse.headers);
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
      console.error('Proxy error:', error);
      return new Response('Bad Gateway', {
        status: 502,
        headers: applySecurityHeaders(new Headers({
          'Content-Type': 'text/plain; charset=utf-8'
        }))
      });
    }
  }
};
