import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { extname, isAbsolute, relative, resolve, sep } from 'node:path';
import { fileURLToPath, URL } from 'node:url';
import { pipeline } from 'node:stream/promises';

const root = fileURLToPath(new URL('../../../', import.meta.url));
const web = resolve(root, 'apps/web');
const assets = new Set(['images', 'gifs', 'data', 'slaves']);
const media = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json',
  '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
  '.gif': 'image/gif', '.svg': 'image/svg+xml', '.mp3': 'audio/mpeg', '.webm': 'video/webm',
  '.woff2': 'font/woff2', '.ico': 'image/x-icon',
};

export async function serveWeb(request, response) {
  try {
    const url = new URL(request.url, 'http://localhost');
    if (url.pathname === '/apps/web') {
      response.writeHead(308, { Location: '/apps/web/' }).end();
      return;
    }
    const parts = decodeURIComponent(url.pathname).split('/').filter(Boolean);
    let base = web;
    if (assets.has(parts[0])) base = resolve(root, parts.shift());
    else if (parts[0] === 'apps' && parts[1] === 'web') parts.splice(0, 2);
    let file = resolve(base, ...(parts.length ? parts : ['index.html']));
    const within = relative(base, file);
    let type = media[extname(file).toLowerCase()];
    if (isAbsolute(within) || within === '..' || within.startsWith(`..${sep}`) || !type) throw new Error();
    let info;
    try {
      info = await stat(file);
    } catch (error) {
      if (error.code !== 'ENOENT' || type !== 'image/png' || base === web) throw error;
      const webp = file.replace(/\.png$/i, '.webp');
      const renamed = webp.replace(/_00001_\.webp$/i, '.webp');
      file = webp;
      try {
        info = await stat(webp);
      } catch (missing) {
        if (missing.code !== 'ENOENT' || renamed === webp) throw missing;
        file = renamed;
        info = await stat(renamed);
      }
      type = 'image/webp';
    }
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
}
