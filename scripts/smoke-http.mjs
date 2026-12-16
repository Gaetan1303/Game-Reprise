/**
 * Smoke test HTTP de la distribution : démarre le serveur compilé sur un port
 * libre, vérifie /health et la garde anti DNS-rebinding (Host étranger → 403).
 * Sortie 0 = distribution jouable. Tout échec affiche la sortie du serveur.
 *
 * Usage : node scripts/smoke-http.mjs [racine-distribution] (défaut : build/)
 */
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { once } from 'node:events';
import { request as httpRequest } from 'node:http';

const root = process.argv[2] ?? 'build';
// Port libre : on lie un serveur éphémère au port 0 puis on le referme.
const port = await new Promise((resolve, reject) => {
  const probe = createServer();
  probe.once('error', reject);
  probe.listen(0, '127.0.0.1', () => {
    const { port } = probe.address();
    probe.close(() => resolve(port));
  });
});
const server = spawn(process.execPath, ['apps/api/src/server.mjs'], {
  cwd: root,
  env: { ...process.env, PORT: String(port), HOST: '127.0.0.1' },
  stdio: ['ignore', 'pipe', 'pipe'],
});
let output = '';
server.stdout.on('data', (chunk) => { output += chunk; });
server.stderr.on('data', (chunk) => { output += chunk; });
// Rattaché immédiatement : si le serveur meurt avant le test, on le saura.
const exited = once(server, 'exit').catch(() => [null, null]);

function fail(message) {
  console.error(`SMOKE KO : ${message}\n--- sortie du serveur ---\n${output || '(vide)'}`);
  server.kill();
  process.exit(1);
}

/** http.request brut : fetch/undici écraserait l'en-tête Host. */
function request(path, headers = {}) {
  return new Promise((resolve, reject) => {
    const req = httpRequest({ host: '127.0.0.1', port, path, headers }, (response) => {
      response.resume();
      response.once('end', () => resolve(response.statusCode));
    });
    req.once('error', reject);
    req.end();
  });
}

const deadline = Date.now() + 10_000;
let health;
while (true) {
  const settled = await Promise.race([
    request('/health').then((status) => ({ status }), (error) => ({ error })),
    exited.then(() => ({ dead: true })),
  ]);
  if (settled.dead) fail('le serveur s\'est arrêté avant de répondre à /health.');
  if (settled.status !== undefined) { health = settled.status; break; }
  if (Date.now() > deadline) fail('le serveur n\'a pas répondu à /health en 10 s.');
  await new Promise((resolve) => setTimeout(resolve, 200));
}
if (health !== 200) fail(`/health a répondu ${health}.`);
const rebinding = await request('/health', { Host: 'evil.example' });
if (rebinding !== 403) fail(`Host étranger accepté (statut ${rebinding}) : garde DNS rebinding inactive.`);
console.log(`SMOKE OK : /health 200, Host étranger rejeté, port ${port}.`);
server.kill();
await Promise.race([exited, new Promise((resolve) => setTimeout(resolve, 3000))]);
process.exit(0);
