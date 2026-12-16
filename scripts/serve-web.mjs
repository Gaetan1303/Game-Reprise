import { createServer } from 'node:http';
import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { extname, isAbsolute, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { pipeline } from 'node:stream/promises';

const root = fileURLToPath(new URL('../', import.meta.url));
const web = resolve(root, 'apps/web');
const port = Number(process.argv[2] ?? 8000);
const assets = new Set(['images', 'gifs', 'data', 'slaves']);
const media = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json',
  '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
  '.gif': 'image/gif', '.svg': 'image/svg+xml', '.mp3': 'audio/mpeg', '.webm': 'video/webm',
  '.woff2': 'font/woff2', '.ico': 'image/x-icon',
};

createServer(async (request, response) => {
  try {
    const url = new URL(request.url, 'http://localhost');
    const parts = decodeURIComponent(url.pathname).split('/').filter(Boolean);
    let base = web;
    if (assets.has(parts[0])) base = resolve(root, parts.shift());
    else if (parts[0] === 'apps' && parts[1] === 'web') parts.splice(0, 2);
    const file = resolve(base, ...(parts.length ? parts : ['index.html']));
    const within = relative(base, file);
    const type = media[extname(file).toLowerCase()];
    if (isAbsolute(within) || within === '..' || within.startsWith(`..${sep}`) || !type) throw new Error();
    const info = await stat(file);
    if (!info.isFile()) throw new Error();
    response.writeHead(200, {
      'Content-Type': type,
      'Content-Length': info.size,
      'X-Content-Type-Options': 'nosniff',
    });
    if (request.method === 'HEAD') response.end();
    else await pipeline(createReadStream(file), response);
  } catch {
    if (!response.headersSent) response.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }).end('Not found');
  }
}).listen(port, '127.0.0.1');
