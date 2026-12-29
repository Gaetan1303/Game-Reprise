import { applyGlobalAction } from '../commands/global.js';
import { startDialogueCommand, dialogueActionCommand } from '../commands/dialogue.js';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { createGameState, dungeonDto, exportSave, restoreSave } from '../../gameState.js';
import { syncDiscoveredNpcs } from './discovery.js';
import { readNpcAsset } from './assets.js';
import { newTsunadeDebtState } from '../quests/tsunadeDebtState.js';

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

it('révèle Kuroba Marraine dans les rues basses à partir du chapitre 4', () => {
  const state = createGameState();
  state.surface.position = 'city';
  state.surface.district = 'city-streets';
  state.tsunadeDebt = newTsunadeDebtState();
  state.tsunadeDebt.chapter = 4;
  state.tsunadeDebt.nodeId = 'ch4.reveal';
  delete state.surface.knownNpcs.marraine;
  syncDiscoveredNpcs(state);
  expect(state.surface.knownNpcs.marraine).toBe('city-streets');
  expect(dungeonDto(state).npcs.npcs.some(npc => npc.npcId === 'marraine')).toBe(true);
  state.tsunadeDebt.chapter = 3;
  syncDiscoveredNpcs(state);
  expect(state.surface.knownNpcs.marraine).toBeUndefined();
});

it('permet d’attaquer un habitant découvert depuis sa fiche ou son dialogue dans le bon quartier', () => {
  const root = mkdtempSync(join(tmpdir(), 'reprise-urban-'));
  try {
    mkdirSync(join(root, 'Urban Fixture'));
    const npcId = 'asset-urban-fixture';
    const state = createGameState();
    state.setupComplete = true;
    state.surface.position = 'city';
    state.surface.district = 'city-streets';
    state.surface.visited.push('city');
    syncDiscoveredNpcs(state, root);
    const available = () => dungeonDto(state).npcs.npcs.find(npc => npc.npcId === npcId)?.urbanAttackAvailable;
    expect(available()).toBe(true);
    state.surface.district = 'city-gate';
    expect(available()).toBe(false);
    expect(() => applyGlobalAction(state, 'urban-start', { npcId })).toThrow(/quartier/);
    state.surface.district = 'city-streets';
    const before = exportSave(state);
    applyGlobalAction(state, 'urban-start', { npcId });
    const resumed = restoreSave(createGameState(), exportSave(state));
    expect(resumed.urbanBattle).toMatchObject({ npcId, cause: 'attack', companionId: null });
    expect(resumed.urbanBattle?.battle.actors).toContainEqual(expect.objectContaining({
      id: 'npc-' + npcId, name: 'Urban Fixture', maxHp: 64, attack: 14,
    }));

    const other = restoreSave(createGameState(), before);
    const dialogue = startDialogueCommand(other, { npcId }).dialogue;
    expect(dialogue.actions).toContainEqual(expect.objectContaining({ id: 'attack', enabled: true }));
    dialogueActionCommand(other, { dialogueId: dialogue.dialogueId, revision: dialogue.revision, actionId: 'attack' });
    expect(other.dialogue).toBeNull();
    expect(other.urbanBattle).toMatchObject({ npcId, cause: 'hostile-dialogue' });
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
