const test = require('node:test');
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const http = require('node:http');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
let server;

function req(rawPath) {
  return new Promise((resolve, reject) => {
    const request = http.request({
      host: '127.0.0.1',
      port: 8081,
      path: rawPath,
      method: 'GET'
    }, res => {
      const chunks = [];
      res.on('data', chunk => chunks.push(chunk));
      res.on('end', () => {
        const buffer = Buffer.concat(chunks);
        resolve({
          status: res.statusCode,
          contentType: res.headers['content-type'],
          contentLength: res.headers['content-length'],
          actualLength: buffer.length,
          body: buffer.toString('utf8')
        });
      });
    });
    request.on('error', reject);
    request.end();
  });
}

function startServer() {
  return new Promise((resolve, reject) => {
    let output = '';
    let stderr = '';

    server = spawn(process.execPath, [path.join('tests', '_capture-server.js')], {
      cwd: ROOT,
      stdio: ['ignore', 'pipe', 'pipe']
    });

    server.stdout.on('data', chunk => {
      output += chunk.toString();
      if (output.includes('Servidor listo')) resolve();
    });
    server.stderr.on('data', chunk => { stderr += chunk.toString(); });
    server.on('error', reject);
    server.on('exit', code => {
      if (!output.includes('Servidor listo')) reject(new Error(`server exited ${code}: ${stderr}`));
    });
  });
}

test.before(async () => { await startServer(); });
test.after(async () => { if (server && !server.killed) server.kill(); });

const HTML_PATHS = [
  '/',
  '/?x=1',
  '/?touch',
  '/index.html?x=1',
  '/index.html?x',
  '/index.html?touch',
  '/nonexistent',
  '/nonexistent?x=1',
  '/nonexistent.css',
  '/nonexistent.css?x=1'
];

for (const rawPath of HTML_PATHS) {
  test(`PENT-04 ${rawPath} -> HTML + correct Content-Type`, async () => {
    const response = await req(rawPath);
    assert.equal(response.status, 200);
    assert.match(response.contentType, /text\/html/i);
    assert.doesNotMatch(response.contentType, /application\/octet-stream/i);
    assert.match(response.body, /<!doctype html>/i);
  });
}

test('PENT-04 /styles/base.css?x=1 -> CSS + correct Content-Type', async () => {
  const response = await req('/styles/base.css?x=1');
  assert.equal(response.status, 200);
  assert.match(response.contentType, /text\/css/i);
  assert.doesNotMatch(response.contentType, /application\/octet-stream/i);
});

test('PENT-04 /styles/base.css?x=1... query does not contaminate extension', async () => {
  const response = await req('/styles/base.css?x=1...');
  assert.equal(response.status, 200);
  assert.match(response.contentType, /text\/css/i);
});

test('PENT-04 query does not alter existing asset Content-Type', async () => {
  const response = await req('/assets/logo.png?x=1');
  assert.equal(response.status, 200);
  assert.match(response.contentType, /image\/png/i);
});

test('PENT-04 query + fallback reset Content-Type + Content-Length', async () => {
  const response = await req('/nonexistent.css?x=1');
  assert.equal(response.status, 200);
  assert.match(response.contentType, /text\/html/i);
  assert.doesNotMatch(response.contentType, /application\/octet-stream/i);
  assert.equal(Number(response.contentLength), response.actualLength);
});
