const http = require('http');
const fs = require('fs');
const path = require('path');

const port = process.env.PORT || 8000;
const host = process.env.HOST || '127.0.0.1';
const rootDir = path.resolve(process.argv[2] || __dirname); // ou outra pasta: node server.js _site

const mimeTypes = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.map': 'application/json; charset=utf-8'
};

// Devolve null se o endereço for inválido ou apontar para ficheiros ocultos (ex.: .git).
function safePath(requestPath) {
  let urlPath;
  try {
    urlPath = decodeURIComponent(requestPath.split('?')[0]);
  } catch {
    return null;
  }

  const normalized = path.posix.normalize(`/${urlPath}`);
  const hasHiddenPart = normalized.split('/').some((part) => part.startsWith('.'));
  return hasHiddenPart || normalized.includes('\0') ? null : normalized;
}

function sendFile(res, filePath, statusCode = 200) {
  fs.readFile(filePath, (err, data) => {
    if (err) {
      res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Erro ao ler o ficheiro solicitado.');
      return;
    }

    const ext = path.extname(filePath).toLowerCase();
    const contentType = mimeTypes[ext] || 'application/octet-stream';
    res.writeHead(statusCode, { 'Content-Type': contentType, 'Cache-Control': 'no-cache' });
    res.end(data);
  });
}

const server = http.createServer((req, res) => {
  const requestedPath = safePath(req.url || '/');
  if (!requestedPath) {
    sendFile(res, path.join(rootDir, '404.html'), 404);
    return;
  }

  const basePath = requestedPath === '/' ? '/index.html' : requestedPath;
  const fullPath = path.join(rootDir, basePath);

  const isInsideRoot = fullPath.startsWith(rootDir + path.sep);
  if (!isInsideRoot) {
    sendFile(res, path.join(rootDir, '404.html'), 404);
    return;
  }

  // Endereços sem .html, como no Cloudflare Pages.
  const query = (req.url.match(/\?.*/) || [''])[0];
  const limpo = requestedPath.replace(/(^|\/)index\.html$/, '$1').replace(/(.)\.html$/, '$1');
  if (limpo !== requestedPath && fs.existsSync(fullPath)) {
    res.writeHead(308, { Location: limpo + query });
    res.end();
    return;
  }

  if (!path.extname(fullPath) && fs.existsSync(`${fullPath}.html`)) {
    sendFile(res, `${fullPath}.html`, 200);
    return;
  }

  fs.stat(fullPath, (err, stats) => {
    if (!err && stats.isFile()) {
      sendFile(res, fullPath, 200);
      return;
    }

    if (!err && stats.isDirectory()) {
      const indexPath = path.join(fullPath, 'index.html');
      fs.stat(indexPath, (indexErr) => {
        if (!indexErr) {
          sendFile(res, indexPath, 200);
        } else {
          sendFile(res, path.join(rootDir, '404.html'), 404);
        }
      });
      return;
    }

    sendFile(res, path.join(rootDir, '404.html'), 404);
  });
});

server.listen(port, host, () => {
  console.log(`Servidor ativo em http://localhost:${server.address().port}`);
});
