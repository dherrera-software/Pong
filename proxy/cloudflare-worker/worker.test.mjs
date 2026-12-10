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

test('buildTargetUrl rewrites /?x=1', () => {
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

test('handleRequest adds clickjacking headers without losing existing CSP/X-Frame-Options', async () => {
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
  assert.equal(response.headers.get('X-Frame-Options'), 'DENY');
  assert.match(response.headers.get('Content-Security-Policy'), /default-src 'self'/);
  assert.match(response.headers.get('Content-Security-Policy'), /frame-ancestors 'none'/);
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
        'Referrer-Policy': 'unsafe-url'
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
});

test('handleRequest appends frame-ancestors when origin has no CSP', async () => {
  const response = await handleRequest(
    new Request('https://proxy.example/', { method: 'GET' }),
    env,
    async () => new Response('<html></html>', { headers: { 'Content-Type': 'text/html' } })
  );

  assert.equal(response.headers.get('X-Frame-Options'), 'DENY');
  assert.equal(response.headers.get('Content-Security-Policy'), "frame-ancestors 'none'");
});

test('method and body are forwarded for non-GET/HEAD requests', async () => {
  let captured;
  await handleRequest(
    new Request('https://proxy.example/submit', { method: 'POST', body: 'hello' }),
    env,
    async (_url, init) => {
      captured = init;
      return new Response(null, { status: 204 });
    }
  );

  assert.equal(captured.method, 'POST');
  assert.equal(captured.body != null, true);
  assert.equal(captured.duplex, 'half');
  // `Request` body is a stream; consume the mock-captured stream to verify content.
  const text = await new Response(captured.body).text();
  assert.equal(text, 'hello');
});

test('outer worker 502 includes clickjacking headers', async () => {
  // Build a Worker instance whose origin fetch rejects by shadowing global fetch.
  const originalFetch = globalThis.fetch;
  const originalConsoleError = console.error;
  globalThis.fetch = async () => { throw new Error('origin down'); };
  console.error = () => {}; // Expected log from the intentionally failed origin.
  try {
    const response = await worker.fetch(new Request('https://proxy.example/'), env);
    assert.equal(response.status, 502);
    assert.equal(response.headers.get('X-Frame-Options'), 'DENY');
    assert.equal(response.headers.get('Content-Security-Policy'), "frame-ancestors 'none'");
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
