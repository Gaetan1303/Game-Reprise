import { describe, expect, it } from 'vitest';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { applyGlobalAction, applyRoomAction, createGameState, dungeonDto, exportSave, restoreSave, townDto } from '../../gameState.js';
import { CITY, FERRY, HOME, STONE, GUILD_CONTRACTS } from '../../../../../packages/content/src/worldMap.js';
import { cityChannelRandom } from '../../../../../packages/sim/src/index.js';
import { cityEventById } from '../../../../../packages/content/src/index.js';

type State = ReturnType<typeof createGameState>;

const PNJ_ASSETS_PRESENT = existsSync(fileURLToPath(new URL('../../../../../PNJ/', import.meta.url)));

function campaign() {
  const state = createGameState();
  applyRoomAction(state, 'floor-1', 'place-trap', { occupantId: 'snare' });
  applyRoomAction(state, 'floor-2', 'place-monster', { occupantId: 'goblin-guard' });
  applyGlobalAction(state, 'start-game');
  applyGlobalAction(state, 'skip-tutorial');
  return state;
}

function command(state: State, id: string, payload: Record<string, unknown> = {}) {
  applyGlobalAction(state, id, { ...payload, requestId: `${id}-${state.city.revision}`, expectedRevision: state.city.revision });
}

function journey(state: State, destination: string) {
  applyGlobalAction(state, 'open-world-map');
  command(state, 'world-travel', { destination });
  if (state.surface.travel) {
    command(state, 'world-resolve-travel', { encounterId: state.surface.travel.id, choice: 'pass' });
  }
}

function visit(state: State, district: string) {
  command(state, 'city-explore', { district });
  const pending = state.city.pendingEvent;
  if (pending) {
    const event = cityEventById(pending.definitionId)!;
    const choiceId = pending.definitionId === 'guard-check' ? 'pay' : event.choices.at(-1)!.id;
    command(state, 'city-resolve-event', { eventId: pending.id, choiceId });
  }
}

describe('JRPG de surface', () => {
  it('A — place le joueur au Hameau après un trajet horodaté et garde la position en changeant de vue', () => {
    const state = campaign();
    const before = state.city.minuteOfDay;
    journey(state, FERRY);
    expect(dungeonDto(state)).toMatchObject({ view: 'settlement', world: { position: FERRY, hour: '09:00' } });
    expect(state.city.minuteOfDay - before).toBe(60);
    applyGlobalAction(state, 'open-hero');
    expect(state.surface.position).toBe(FERRY);
    expect(dungeonDto(state).navigation.map((action) => action.label)).toEqual(['Donjon', 'Monde', state.player.name, 'Inventaire', 'Journal']);
  });

  it('keeps the dungeon and its room management accessible from the world map', () => {
    const state = campaign();
    journey(state, FERRY);
    command(state, 'open-buildings');
    expect(dungeonDto(state).view).toBe('buildings');
    applyRoomAction(state, 'floor-3', 'place-trap', { occupantId: 'snare' });
    expect(dungeonDto(state).world.position).toBe(FERRY);
  });

  it('B/C — découvre une habitante lors d’une visite réelle et retrouve sa fiche après chargement', () => {
    const candidates = Array.from({ length: 60 }, (_, index) => (index + 1) * 991);
    let discovered: State | undefined;
    for (const seed of candidates) {
      const state = campaign();
      state.city.rngSeed = seed;
      journey(state, CITY);
      expect(dungeonDto(state).npcs.npcs.some((npc) => npc.npcId === 'villageoise')).toBe(false);
      command(state, 'city-explore', { district: 'city-streets' });
      expect(state.city.minuteOfDay).toBe(585);
      const event = state.city.pendingEvent;
      if (event?.definitionId.includes('villageoise')) {
        command(state, 'city-resolve-event', { eventId: event.id, choiceId: cityEventById(event.definitionId)!.choices[0]!.id });
        discovered = state;
        break;
      }
    }
    expect(discovered?.city.dossiers.villageoise).toBeDefined();
    const villageoise = dungeonDto(discovered!).npcs.npcs.find((npc) => npc.npcId === 'villageoise');
    if (PNJ_ASSETS_PRESENT) {
      expect(villageoise?.profileImage).toContain('/pnj-assets/Villageoise/calm/');
    } else {
      expect(villageoise?.profileImage).toBeUndefined();
    }
    expect(villageoise?.actions.every((action) => action.enabled)).toBe(true);
    const restored = restoreSave(campaign(), exportSave(discovered!));
    expect(dungeonDto(restored).npcs.npcs).toEqual(expect.arrayContaining([expect.objectContaining({ npcId: 'villageoise' })]));
    expect(restored.city.pendingEvent).toBeNull();
    expect(restored.activeView).toBe('town');
  });

  it('D — recoupe deux indices persistants, révèle la route et clôt l’objectif à l’arrivée', () => {
    const state = campaign();
    journey(state, CITY);
    visit(state, 'city-streets');
    command(state, 'world-investigate', { step: 'discover' });
    visit(state, 'city-gate');
    command(state, 'world-investigate', { step: 'interview' });
    journey(state, FERRY);
    command(state, 'world-investigate', { step: 'observe' });
    const restored = restoreSave(campaign(), exportSave(state));
    journey(restored, CITY);
    visit(restored, 'city-streets');
    command(restored, 'world-investigate', { step: 'confirm' });
    expect(restored.surface.investigation.stage).toBe('confirmed');
    journey(restored, FERRY);
    journey(restored, STONE);
    expect(dungeonDto(restored).world.journal.find((quest) => quest.id === 'pierre-muette')?.done).toBe(true);
  });

  it('E — inscrit le joueur, vérifie le rapport et ne verse la récompense qu’une fois', () => {
    const state = campaign();
    journey(state, CITY);
    applyGlobalAction(state, 'enter-town-location', { locationId: 'adventurers-guild' });
    expect(dungeonDto(state).world.guild.status).toBe('introduced');
    const receptionist = dungeonDto(state).npcs.npcs.find((npc) => npc.npcId === 'receptionist');
    if (PNJ_ASSETS_PRESENT) {
      expect(receptionist?.profileImage).toBe('/pnj-assets/Receptionist/calm/0_00002_.png');
      expect(receptionist?.lustActs?.every((act) => act.image.startsWith('/pnj-assets/Receptionist/acts/'))).toBe(true);
    } else {
      expect(receptionist?.profileImage).toBeUndefined();
      expect(receptionist?.lustActs).toBeUndefined();
    }
    const contractId = 'reconnaissance-des-passeurs';
    command(state, 'world-guild', { step: 'join' });
    command(state, 'world-guild', { step: 'accept', contractId });
    expect(() => command(state, 'world-guild', { step: 'claim', contractId })).toThrow(/indisponible/);
    journey(state, FERRY);
    command(state, 'world-guild', { step: 'survey', contractId });
    journey(state, CITY);
    applyGlobalAction(state, 'enter-town-location', { locationId: 'adventurers-guild' });
    const before = state.dungeon.gold;
    const payload = { step: 'claim', contractId, requestId: 'claim-replay' };
    applyGlobalAction(state, 'world-guild', payload);
    applyGlobalAction(state, 'world-guild', payload);
    expect(() => command(state, 'world-guild', { step: 'claim', contractId })).toThrow(/indisponible/);
    expect(state.dungeon.gold - before).toBe(GUILD_CONTRACTS[0].gold);
    expect(dungeonDto(state).world.guild.rank).toBe('Éclaireur');
    const exploration = 'relais-des-invoques';
    command(state, 'world-guild', { step: 'accept', contractId: exploration });
    journey(state, 'comptoir-des-invoques');
    command(state, 'world-guild', { step: 'survey', contractId: exploration });
    journey(state, CITY);
    applyGlobalAction(state, 'enter-town-location', { locationId: 'adventurers-guild' });
    command(state, 'world-guild', { step: 'claim', contractId: exploration });
    expect(state.dungeon.gold - before).toBe(GUILD_CONTRACTS[0].gold + GUILD_CONTRACTS[1].gold);
  });

  it('F — prépare et commence la nuit seulement après le retour', () => {
    const state = campaign();
    journey(state, CITY);
    expect(() => applyGlobalAction(state, 'end-day')).toThrow(/Retournez/);
    journey(state, HOME);
    applyGlobalAction(state, 'end-day');
    expect(state.activeRaid).not.toBeNull();
  });

  it('G — conserve une rencontre de voyage et l’heure après sauvegarde', () => {
    const state = campaign();
    journey(state, FERRY);
    state.city.rngSeed = Array.from({ length: 100 }, (_, index) => index).find((seed) =>
      cityChannelRandom({ ...state.city, rngSeed: seed }, 'world-travel', state.day)() < .15)!;
    command(state, 'world-travel', { destination: CITY });
    expect(state.surface.travel?.to).toBe(CITY);
    const restored = restoreSave(campaign(), exportSave(state));
    expect(restored.surface).toEqual(state.surface);
    expect(restored.city.minuteOfDay).toBe(state.city.minuteOfDay);
    expect(restored.activeView).toBe('world-map');
    const before = restored.storyClues;
    command(restored, 'world-resolve-travel', { encounterId: restored.surface.travel!.id, choice: 'speak' });
    expect(restored.storyClues).toBe(before + 1);
    expect(restored.surface.position).toBe(CITY);
  });

  it('H — bloque les raccourcis, le manque de temps et l’infiltration sans énergie atomiquement', () => {
    const state = campaign();
    const snapshot = () => exportSave(state);
    const home = snapshot();
    expect(() => command(state, 'world-travel', { destination: STONE })).toThrow(/Pierre-Muette/);
    expect(() => applyGlobalAction(state, 'open-town')).toThrow(/carte/);
    expect(() => applyGlobalAction(state, 'purchase-treasure', { itemId: 'mana-phial' })).toThrow(/boutique/);
    expect(snapshot()).toBe(home);
    journey(state, CITY);
    state.player.energy = 0;
    state.city.minuteOfDay = 1155;
    const late = snapshot();
    expect(() => command(state, 'city-explore', { district: 'city-gate' })).toThrow(/rentrer/);
    expect(() => command(state, 'city-infiltrate')).toThrow(/resources/i);
    expect(snapshot()).toBe(late);
    expect(townDto(state).locations.some((location) => location.enabled)).toBe(false);
    journey(state, HOME);
    expect(state.city.minuteOfDay).toBe(1200);
  });

  it('range, restaure et utilise une fiole sans contourner le cap de mana', () => {
    const state = campaign();
    journey(state, CITY);
    applyGlobalAction(state, 'enter-town-location', { locationId: 'treasure-shop' });
    const gold = state.dungeon.gold;
    state.player.mana = 10;
    applyGlobalAction(state, 'purchase-treasure', { itemId: 'mana-phial', store: true });
    expect(state.dungeon.gold).toBe(gold - 120n);
    const restored = restoreSave(campaign(), exportSave(state));
    applyGlobalAction(restored, 'open-inventory');
    const before = exportSave(restored);
    expect(() => applyGlobalAction(restored, 'use-consumable', { itemId: 'mana-phial' })).toThrow(/plein/);
    expect(exportSave(restored)).toBe(before);
    restored.player.mana = 9;
    applyGlobalAction(restored, 'use-consumable', { itemId: 'mana-phial' });
    expect(restored.player.mana).toBe(10);
    expect(dungeonDto(restored).inventory?.consumables).toEqual([]);
  });

  it('migre un ancien événement tardif sans réinitialiser la campagne', () => {
    const state = campaign();
    const save = JSON.parse(exportSave(state));
    delete save.world;
    save.city.minuteOfDay = 1190;
    save.city.pendingEvent = { id: 'legacy', definitionId: 'npc-street-vendor', day: state.day, minute: 1190, status: 'pending' };
    const restored = restoreSave(campaign(), JSON.stringify(save));
    expect(restored.surface.position).toBe(CITY);
    expect(restored.city.minuteOfDay).toBe(1190);
    command(restored, 'city-resolve-event', { eventId: 'legacy', choiceId: cityEventById('npc-street-vendor')!.choices.at(-1)!.id });
    journey(restored, HOME);
    expect(restored.city.minuteOfDay).toBe(1200);
  });
});
