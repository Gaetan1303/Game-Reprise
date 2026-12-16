import { createServer } from 'node:http';
import process from 'node:process';
import { serveWeb } from '../../src/infra/http/static-web.mjs';

const port = Number(process.argv[2] ?? 8000);
createServer(serveWeb).listen(port, '127.0.0.1', () => process.send?.('ready'));
