import test from 'node:test';
import assert from 'node:assert/strict';
import worker, { buildTargetUrl, handleRequest } from './worker.mjs';

const env = {
  ORIGIN_URL: 'https://dherrera-software.github.io',
  ORIGIN_BASE_PATH: '/Pong'
};

test('buildTargetUrl rewrites root + query to GitHub Pages /Pong/', () => {
  assert.equal(
    buildTargetUrl('https://proxy.example/?x=1', env).toString(),
    'https://dherrera-software.github.io/Pong/?x=1'
  );
});

test('buildTargetUrl rewrites /index.html?x=1', () => {
  assert.equal(
    buildTargetUrl('https://proxy.example/index.html?x=1', env).toString(),
    'https://dherrera-software.github.io/Pong/index.html?x=1'
  );
});

test('buildTargetUrl rewrites /styles/base.css?x=1', () => {
  assert.equal(
    buildTargetUrl('https://proxy.example/styles/base.css?x=1', env).toString(),
    'https://dherrera-software.github.io/Pong/styles/base.css?x=1'
  );
});

test('buildTargetUrl preserves query but not fragments; ORIGIN can override', () => {
  const target = buildTargetUrl('https://proxy.example/assets/logo.png?v=1#frag', {
    ORIGIN_URL: 'https://cdn.example',
    ORIGIN_BASE_PATH: ''
  });
  assert.equal(target.toString(), 'https://cdn.example/assets/logo.png?v=1');
});

test('buildTargetUrl blocks encoded traversal, double-encoded traversal, raw dot-dot, backslashes, and NUL bytes', () => {
  for (const url of [
    'https://proxy.example/%2e%2e/other-repo/',
    'https://proxy.example/%252e%252e/other-repo/',
    'https://proxy.example/assets/%2e%2e/%2e%2e/secret',
    'https://proxy.example/../other-repo/',
    'https://proxy.example/styles\\base.css',
    'https://proxy.example/%5cother',
    'https://proxy.example/%255cother'
  ]) {
    assert.throws(
      () => buildTargetUrl(url, env),
      (err) => err?.statusCode === 403,
      `Expected 403 for ${url}`
    );
  }

  for (const badUrl of [
    'https://proxy.example/%E0%A4%A',
    'https://proxy.example/index.html%00.png',
    'https://proxy.example/index.html%2500.png'
  ]) {
    assert.throws(
      () => buildTargetUrl(badUrl, env),
      (err) => err?.statusCode === 400,
      `Expected 400 for ${badUrl}`
    );
  }
});

test('handleRequest adds clickjacking and strict CSP headers without losing existing CSP', async () => {
  let capturedUrl;
  let capturedInit;
  const originResponse = new Response('ok', {
    status: 200,
    headers: {
      'Content-Type': 'text/css; charset=utf-8',
      'Content-Security-Policy': "default-src 'self'",
      'X-Frame-Options': 'SAMEORIGIN'
    }
  });

  const response = await handleRequest(
    new Request('https://proxy.example/styles/base.css?x=1', { method: 'GET' }),
    env,
    async (url, init) => {
      capturedUrl = url;
      capturedInit = init;
      return originResponse;
    }
  );

  assert.equal(capturedUrl.toString(), 'https://dherrera-software.github.io/Pong/styles/base.css?x=1');
  assert.equal(capturedInit.method, 'GET');
  assert.equal(capturedInit.redirect, 'manual');
  assert.equal(response.headers.get('X-Frame-Options'), 'DENY');
  assert.match(response.headers.get('Content-Security-Policy'), /default-src 'self'/);
  assert.match(response.headers.get('Content-Security-Policy'), /frame-ancestors 'none'/);
  assert.match(response.headers.get('Content-Security-Policy'), /object-src 'none'/);
  assert.equal(response.headers.get('Content-Type'), 'text/css; charset=utf-8');
  assert.equal(await response.text(), 'ok');
});

test('handleRequest adds PENT-03 security headers and replaces weaker origin values', async () => {
  const response = await handleRequest(
    new Request('https://proxy.example/', { method: 'GET' }),
    env,
    async () => new Response('ok', {
      headers: {
        'X-Content-Type-Options': 'no',
        'Permissions-Policy': 'camera=*, microphone=*, fullscreen=(), autoplay=(), gamepad=()',
        'Cross-Origin-Opener-Policy': 'unsafe-none',
        'Referrer-Policy': 'unsafe-url',
        'Set-Cookie': 'session=leak; Path=/',
        'Access-Control-Allow-Origin': '*'
      }
    })
  );

  assert.equal(response.headers.get('X-Content-Type-Options'), 'nosniff');
  assert.equal(
    response.headers.get('Permissions-Policy'),
    'camera=(), microphone=(), geolocation=(), payment=(), usb=()'
  );
  assert.equal(response.headers.get('Cross-Origin-Opener-Policy'), 'same-origin');
  assert.equal(response.headers.get('Referrer-Policy'), 'no-referrer');
  assert.equal(response.headers.get('Set-Cookie'), null);
  assert.equal(response.headers.get('Access-Control-Allow-Origin'), null);
});

test('handleRequest applies full CSP when origin has no CSP', async () => {
  const response = await handleRequest(
    new Request('https://proxy.example/', { method: 'HEAD' }),
    env,
    async () => new Response(null, { headers: { 'Content-Type': 'text/html' } })
  );

  assert.equal(response.headers.get('X-Frame-Options'), 'DENY');
  assert.match(response.headers.get('Content-Security-Policy'), /default-src 'self'/);
  assert.match(response.headers.get('Content-Security-Policy'), /frame-ancestors 'none'/);
});

test('handleRequest rejects non-GET/HEAD methods with 405 and security headers', async () => {
  let called = false;
  for (const method of ['POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS']) {
    const response = await handleRequest(
      new Request('https://proxy.example/submit', { method }),
      env,
      async () => {
        called = true;
        return new Response('should not reach origin');
      }
    );

    assert.equal(response.status, 405);
    assert.equal(response.headers.get('Allow'), 'GET, HEAD');
    assert.equal(response.headers.get('X-Frame-Options'), 'DENY');
    assert.equal(response.headers.get('X-Content-Type-Options'), 'nosniff');
  }
  assert.equal(called, false);
});

test('handleRequest strips sensitive request headers before calling origin', async () => {
  let capturedHeaders;
  await handleRequest(
    new Request('https://proxy.example/index.html', {
      method: 'GET',
      headers: {
        Accept: 'text/html',
        'If-None-Match': '"abc"',
        Cookie: 'sid=secret',
        Authorization: 'Bearer super-secret',
        'X-Custom-Token': 'private'
      }
    }),
    env,
    async (_url, init) => {
      capturedHeaders = init.headers;
      return new Response('ok', { status: 200 });
    }
  );

  assert.equal(capturedHeaders.get('accept'), 'text/html');
  assert.equal(capturedHeaders.get('if-none-match'), '"abc"');
  assert.equal(capturedHeaders.get('cookie'), null);
  assert.equal(capturedHeaders.get('authorization'), null);
  assert.equal(capturedHeaders.get('x-custom-token'), null);
});

test('handleRequest rewrites in-scope redirects and blocks off-origin/out-of-base redirects', async () => {
  const internalRedirect = await handleRequest(
    new Request('https://proxy.example/assets', { method: 'GET' }),
    env,
    async () => new Response(null, {
      status: 301,
      headers: { Location: 'https://dherrera-software.github.io/Pong/assets/?v=1' }
    })
  );
  assert.equal(internalRedirect.status, 301);
  assert.equal(internalRedirect.headers.get('Location'), '/assets/?v=1');
  assert.equal(internalRedirect.headers.get('X-Frame-Options'), 'DENY');

  const externalRedirect = await handleRequest(
    new Request('https://proxy.example/out', { method: 'GET' }),
    env,
    async () => new Response(null, {
      status: 302,
      headers: { Location: 'https://evil.example/phish' }
    })
  );
  assert.equal(externalRedirect.status, 502);
  assert.equal(externalRedirect.headers.get('X-Frame-Options'), 'DENY');

  const escapedBaseRedirect = await handleRequest(
    new Request('https://proxy.example/out', { method: 'GET' }),
    env,
    async () => new Response(null, {
      status: 302,
      headers: { Location: 'https://dherrera-software.github.io/OtherRepo/' }
    })
  );
  assert.equal(escapedBaseRedirect.status, 502);
});

test('outer worker returns 403/400 on blocked paths and 502 on upstream failure with security headers', async () => {
  const originalFetch = globalThis.fetch;
  const originalConsoleError = console.error;
  globalThis.fetch = async () => { throw new Error('origin down'); };
  console.error = () => {};
  try {
    const forbidden = await worker.fetch(new Request('https://proxy.example/%252e%252e/other'), env);
    assert.equal(forbidden.status, 403);
    assert.equal(forbidden.headers.get('X-Frame-Options'), 'DENY');
    assert.equal(forbidden.headers.get('X-Content-Type-Options'), 'nosniff');

    const badRequest = await worker.fetch(new Request('https://proxy.example/index.html%00.png'), env);
    assert.equal(badRequest.status, 400);
    assert.equal(badRequest.headers.get('X-Frame-Options'), 'DENY');

    const response = await worker.fetch(new Request('https://proxy.example/'), env);
    assert.equal(response.status, 502);
    assert.equal(response.headers.get('X-Frame-Options'), 'DENY');
    assert.match(response.headers.get('Content-Security-Policy'), /frame-ancestors 'none'/);
    assert.equal(response.headers.get('X-Content-Type-Options'), 'nosniff');
    assert.equal(
      response.headers.get('Permissions-Policy'),
      'camera=(), microphone=(), geolocation=(), payment=(), usb=()'
    );
    assert.equal(response.headers.get('Cross-Origin-Opener-Policy'), 'same-origin');
    assert.equal(response.headers.get('Referrer-Policy'), 'no-referrer');
  } finally {
    globalThis.fetch = originalFetch;
    console.error = originalConsoleError;
  }
});
