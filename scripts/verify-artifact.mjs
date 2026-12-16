/**
 * Validation d'une distribution extraite : le manifest.json embarqué liste
 * chaque fichier autorisé avec son empreinte SHA-256 ; cette vérification
 * relit l'archive extraite et échoue au premier écart (fichier manquant,
 * corrompu, non déclaré).
 *
 * Usage : node scripts/verify-artifact.mjs <racine-extraite>
 */
import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { readFile, readdir } from 'node:fs/promises';
import { join, relative } from 'node:path';

const root = process.argv[2];
if (!root) {
  console.error('Usage : node scripts/verify-artifact.mjs <racine-extraite>');
  process.exit(1);
}

const manifestPath = join(root, 'manifest.json');
const expected = JSON.parse(await readFile(manifestPath, 'utf8'));

function sha256(file) {
  return new Promise((resolve, reject) => {
    const hash = createHash('sha256');
    createReadStream(file).on('data', (chunk) => hash.update(chunk)).on('end', () => resolve(hash.digest('hex'))).on('error', reject);
  });
}

const present = new Set();
for (const dir of [root, join(root, 'apps'), join(root, 'packages'), join(root, 'src')]) {
  let entries;
  try { entries = await readdir(dir, { recursive: true, withFileTypes: true }); } catch { continue; }
  for (const entry of entries) {
    if (!entry.isFile()) continue;
    if (entry.parentPath.split(/[\\/]/).includes('node_modules')) continue;
    present.add(relative(root, join(entry.parentPath, entry.name)).replaceAll('\\', '/'));
  }
}

let mismatches = 0;
for (const [path, hash] of Object.entries(expected)) {
  if (!present.has(path)) {
    console.error(`MANIFESTE KO : fichier déclaré absent de l'archive : ${path}`);
    mismatches += 1;
    continue;
  }
  if (await sha256(join(root, path)) !== hash) {
    console.error(`MANIFESTE KO : empreinte SHA-256 divergente : ${path}`);
    mismatches += 1;
  }
}
const undeclared = [...present].filter((path) => !(path in expected) && path !== 'manifest.json');
if (undeclared.length) {
  console.error(`MANIFESTE KO : fichiers non déclarés : ${undeclared.slice(0, 10).join(', ')}${undeclared.length > 10 ? '…' : ''}`);
  mismatches += 1;
}
if (mismatches) process.exit(1);
console.log(`ARCHIVE VALIDÉE : ${Object.keys(expected).length} fichiers conformes au manifeste SHA-256.`);
