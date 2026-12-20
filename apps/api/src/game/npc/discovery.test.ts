import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { createGameState, dungeonDto, exportSave, restoreSave } from '../../gameState.js';
import { syncDiscoveredNpcs } from './discovery.js';
import { readNpcAsset } from './assets.js';

it('détecte un nouveau dossier en cours de partie et conserve son identité à la reprise', () => {
  const root = mkdtempSync(join(tmpdir(), 'reprise-npc-discovery-'));
  try {
    const state = createGameState();
    state.surface.position = 'city';
    state.surface.visited.push('city');
    state.surface.district = 'city-streets';
    syncDiscoveredNpcs(state, root);
    const id = 'asset-discovery-fixture';
    expect(state.dungeon.characters.has(`npc-${id}`)).toBe(false);
    mkdirSync(join(root, 'Discovery Fixture'));
    syncDiscoveredNpcs(state, root);
    const character = state.dungeon.characters.get(`npc-${id}`);
    expect(character?.identity.name).toBe('Discovery Fixture');
    expect(state.surface.knownNpcs[id]).toBe('city-streets');
    expect(dungeonDto(state).npcs.npcs.find(npc => npc.npcId === id)?.actions.length).toBeGreaterThan(0);
    const portraitFolder = join(root, 'Discovery Fixture', 'calm');
    mkdirSync(portraitFolder);
    const portraitFile = join(portraitFolder, '0.png');
    writeFileSync(portraitFile, 'portrait fixture');
    syncDiscoveredNpcs(state, root);
    expect(state.dungeon.characters.get(`npc-${id}`)).toBe(character);
    expect(character?.identity.portrait).toBe('/pnj-assets/Discovery%20Fixture/calm/0.png');
    expect(readNpcAsset('Discovery Fixture', 'calm', '0.png')).toBe(portraitFile);
    const resumed = restoreSave(createGameState(), exportSave(state));
    expect(resumed.dungeon.characters.get(`npc-${id}`)).toEqual(character);
    expect(resumed.surface.knownNpcs[id]).toBe('city-streets');
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
