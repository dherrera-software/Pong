const http = require('http');
const fs = require('fs/promises');
const { createReadStream } = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..', 'dist');
const HOST = '127.0.0.1';
const PORT = 8081;

const MIME_MAP = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.ico': 'image/x-icon',
  '.svg': 'image/svg+xml',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.ogg': 'audio/ogg',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.wasm': 'application/wasm',
  '.pdf': 'application/pdf',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.otf': 'font/otf'
};

function httpError(statusCode, message) {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
}

function safeEnd(res, data) {
  try {
    res.end(data);
  } catch {
    // La conexión puede haberse cerrado; no propagar errores por petición.
  }
}

function sendError(res, statusCode, message = '') {
  try {
    if (res.headersSent || res.writableEnded) {
      safeEnd(res);
      return;
    }

    res.writeHead(statusCode, {
      'Content-Type': 'text/plain; charset=utf-8',
      'X-Content-Type-Options': 'nosniff'
    });
    safeEnd(res, message);
  } catch {
    // La conexión puede haberse cerrado; no propagar errores por petición.
    safeEnd(res);
  }
}

function inside(root, target) {
  const normalizeCase = process.platform === 'win32'
    ? value => value.toLowerCase()
    : value => value;

  const rootValue = normalizeCase(root);
  const targetValue = normalizeCase(target);
  const rootPrefix = rootValue.endsWith(path.sep) ? rootValue : rootValue + path.sep;

  return targetValue === rootValue || targetValue.startsWith(rootPrefix);
}

function hasDotDotSegments(value) {
  if (!value) return false;

  let decoded = value;
  try {
    decoded = decodeURIComponent(value);
  } catch {
    // Malformed URLs are rejected separately.
  }

  return value.split(/[\\/]+/).includes('..') ||
    decoded.split(/[\\/]+/).includes('..');
}

function rawPathnameFromTarget(rawTarget) {
  const match = /^[^?#]*/.exec(rawTarget);
  return match ? match[0] : '';
}

function contentType(filePath) {
  return MIME_MAP[path.extname(filePath).toLowerCase()] || 'application/octet-stream';
}

function isMissingFileError(error) {
  return error && (error.code === 'ENOENT' || error.code === 'ENOTDIR');
}

async function resolveFile(candidate, rootReal) {
  let realFile;

  try {
    realFile = await fs.realpath(candidate);
  } catch (error) {
    if (isMissingFileError(error)) return { kind: 'missing' };
    throw error;
  }

  // Si hay symlinks, validar el destino real, no solo la ruta pedida.
  if (!inside(rootReal, realFile)) {
    throw httpError(403, 'forbidden');
  }

  let stat;
  try {
    stat = await fs.stat(realFile);
  } catch (error) {
    if (isMissingFileError(error)) return { kind: 'missing' };
    throw error;
  }

  if (!stat.isFile()) return { kind: 'not-file' };

  return {
    kind: 'file',
    filePath: realFile,
    size: stat.size
  };
}

async function serveFile(res, file, headOnly) {
  const headers = {
    'Content-Type': contentType(file.filePath),
    'Content-Length': file.size,
    'X-Content-Type-Options': 'nosniff'
  };

  res.writeHead(200, headers);
  if (headOnly) {
    res.end();
    return;
  }

  const stream = createReadStream(file.filePath);

  stream.on('error', error => {
    console.error('Error leyendo archivo:', error);
    if (!res.headersSent) sendError(res, 500, 'read error');
    else safeEnd(res);
  });

  res.on('error', () => {
    try {
      stream.destroy();
    } catch {
      // El stream puede ya estar cerrado.
    }
  });
  stream.pipe(res);
}

async function handleRequest(req, res) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405, {
      'Allow': 'GET, HEAD',
      'Content-Type': 'text/plain; charset=utf-8',
      'X-Content-Type-Options': 'nosniff'
    });
    res.end();
    return;
  }

  const rawTarget = req.url ?? '/';

  let url;
  try {
    url = new URL(rawTarget, 'http://localhost');
  } catch {
    throw httpError(400, 'bad request');
  }

  let pathname;
  try {
    // decodeURIComponent, no decodeURI; query/hash ya separados por URL.
    pathname = decodeURIComponent(url.pathname);
  } catch {
    throw httpError(400, 'bad request');
  }

  if (pathname.includes('\0')) throw httpError(400, 'bad request');
  if (pathname.includes('\\')) throw httpError(403, 'forbidden');
  if (/^\/?[a-zA-Z]:[\\/]/.test(pathname)) throw httpError(403, 'forbidden');

  // Rechazar segmentos `..`, incluso si URL ya hubiera normalizado alguno.
  if (
    hasDotDotSegments(rawPathnameFromTarget(rawTarget)) ||
    hasDotDotSegments(url.pathname) ||
    hasDotDotSegments(pathname)
  ) {
    throw httpError(403, 'forbidden');
  }

  if (pathname === '' || pathname === '/') pathname = '/index.html';

  const rootReal = await fs.realpath(ROOT);
  const candidate = path.resolve(rootReal, '.' + pathname);

  if (!inside(rootReal, candidate)) throw httpError(403, 'forbidden');

  let resolved = await resolveFile(candidate, rootReal);

  if (resolved.kind === 'missing') {
    // Fallback SPA explícito; Content-Type y Content-Length se recalculan.
    const spaCandidate = path.join(rootReal, 'index.html');
    const spa = await resolveFile(spaCandidate, rootReal);
    if (spa.kind === 'file') resolved = spa;
    else throw httpError(404, 'not found');
  } else if (resolved.kind === 'not-file') {
    throw httpError(404, 'not found');
  }

  if (resolved.kind !== 'file') throw httpError(404, 'not found');
  await serveFile(res, resolved, req.method === 'HEAD');
}

const server = http.createServer(async (req, res) => {
  req.on('error', error => console.error('Error request:', error));
  res.on('error', error => console.error('Error response:', error));

  try {
    await handleRequest(req, res);
  } catch (error) {
    const statusCode = typeof error?.statusCode === 'number' ? error.statusCode : 500;
    if (statusCode === 500) console.error('Error petición:', error);
    sendError(res, statusCode, statusCode === 500 ? 'internal server error' : error.message);
  }
});

server.on('error', error => console.error('Error servidor:', error));
server.on('clientError', (_error, socket) => {
  try {
    if (socket.writable) socket.end('HTTP/1.1 400 Bad Request\r\nConnection: close\r\n\r\n');
  } catch {
    // Ignorar sockets ya cerrados.
  }
});

server.listen(PORT, HOST, () => console.log(`Servidor listo en http://${HOST}:${PORT}`));
