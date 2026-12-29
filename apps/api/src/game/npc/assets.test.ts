import { mkdtempSync, mkdirSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { discoverNpcAssets, npcActImage, npcActScenes, npcScenesByTags, readNpcAsset } from './assets.js';

it('does not use raider priestess scenes for the civilian priestess NPC', () => {
  expect(npcActScenes('pretresse').every(scene => !scene.url.includes('/images/classes/priestess/') || !scene.url.includes('/acts/'))).toBe(true);
  expect(npcActImage('pretresse', 'tease')).not.toContain('/images/classes/priestess/0/calm/acts/');
});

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

it('actualise le sous-dossier d’un acte sans dépendre de la date de son parent', () => {
  const root = mkdtempSync(join(tmpdir(), 'nested-npc-'));
  const folder = 'Nested Fixture';
  const nested = join(root, folder, 'acts', 'kiss');
  try {
    mkdirSync(nested, { recursive: true });
    writeFileSync(join(nested, 'scene_a.webp'), 'a');
    discoverNpcAssets(root);
    const id = 'asset-nested-fixture';
    expect(npcActImage(id, 'kiss')).toContain('scene_a.webp');
    rmSync(join(nested, 'scene_a.webp'));
    writeFileSync(join(nested, 'scene_b.webp'), 'b');
    utimesSync(nested, 100, 100);
    expect(npcActImage(id, 'kiss')).toContain('scene_a.webp');
    discoverNpcAssets(root);
    expect(npcActImage(id, 'kiss')).toContain('scene_b.webp');
    expect(readNpcAsset(folder, 'acts', 'kiss/scene_a.webp')).toBeNull();
    expect(readNpcAsset(folder, 'acts', 'kiss/scene_b.webp')).toBe(join(nested, 'scene_b.webp'));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

it('retrouve la scène du PNJ dans acts avec le tag fesse pour le sort Spank', () => {
  const root = mkdtempSync(join(tmpdir(), 'fesse-npc-'));
  const folder = 'Fesse Fixture';
  try {
    mkdirSync(join(root, folder, 'acts', 'fesse'), { recursive: true });
    writeFileSync(join(root, folder, 'acts', 'fesse', 'thumb_00001_.webp'), 'thumb');
    writeFileSync(join(root, folder, 'acts', 'fesse', 'scene_00001_.webp'), 'scene');
    discoverNpcAssets(root);
    const id = 'asset-fesse-fixture';
    const image = `/pnj-assets/${encodeURIComponent(folder)}/acts/fesse%2Fscene_00001_.webp`;
    expect(npcActImage(id, 'spank')).toBe(image);
    expect(npcScenesByTags(id, ['spank', 'fesse'])[0]?.url).toBe(image);
    expect(readNpcAsset(folder, 'acts', 'fesse/scene_00001_.webp')).toBe(join(root, folder, 'acts', 'fesse', 'scene_00001_.webp'));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
