import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { discoverNpcAssets, npcActImage, npcActScenes, readNpcAsset } from './assets.js';

it('relie les préliminaires tagués aux actes d’un PNJ découvert et montre un portrait de repli', () => {
  const root = mkdtempSync(join(tmpdir(), 'reprise-npc-acts-'));
  const folder = 'Foreplay Fixture';
  try {
    mkdirSync(join(root, folder, 'acts'), { recursive: true });
    mkdirSync(join(root, folder, 'calm'));
    writeFileSync(join(root, folder, 'calm', '0.png'), 'portrait');
    for (const tag of ['inspect', 'kiss', 'undress', 'vibrator', 'deepthroat']) {
      writeFileSync(join(root, folder, 'acts', `fixture_${tag}_00001_.png`), tag);
    }
    discoverNpcAssets(root);
    const id = 'asset-foreplay-fixture';
    const acts = npcActScenes(id);
    expect(acts.map(entry => entry.act)).toEqual(expect.arrayContaining(['tease', 'kiss', 'undress', 'toy', 'oral']));
    expect(npcActImage(id, 'tease')).toContain('fixture_inspect_00001_.png');
    expect(npcActImage(id, 'undress')).toContain('fixture_undress_00001_.png');
    expect(npcActImage(id, 'spank')).toContain('/calm/0.png');
    expect(readNpcAsset(folder, 'acts', 'fixture_inspect_00001_.png')).toBe(join(root, folder, 'acts', 'fixture_inspect_00001_.png'));
    writeFileSync(join(root, folder, 'acts', 'fixture_spank_00001_.png'), 'spank');
    discoverNpcAssets(root);
    expect(npcActImage(id, 'spank')).toContain('fixture_spank_00001_.png');
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
