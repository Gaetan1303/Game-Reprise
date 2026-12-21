import { describe, expect, it } from 'vitest';
import { applyGlobalAction, applyRoomAction, createGameState, dungeonDto, exportSave, restoreSave, townDto } from '../../gameState.js';
import { CITY, FERRY, HOME, STONE, GUILD_CONTRACTS } from '../../../../../packages/content/src/worldMap.js';
import { cityChannelRandom } from '../../../../../packages/sim/src/index.js';
import { cityEventById } from '../../../../../packages/content/src/index.js';
import { npcDefinitionById } from '../../../../../packages/content/src/npcs.js';
import { GUILD_MISSION_TEXTS, PLANNED_GUILD_CONTRACTS } from '../../../../../packages/content/src/city/guildMissions.js';
import { dialogueDto } from '../dialogue/dto.js';
import { getRelation } from '../relations/engine.js';
import { endDialogueCommand } from '../commands/dialogue.js';

type State = ReturnType<typeof createGameState>;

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
    expect(villageoise?.profileImage).toMatch(/^\/(?:images\/classes\/hunter\/0|pnj-assets\/Villageoise)\/calm\/[^/]+\.(?:png|webp)$/i);
    expect(villageoise?.actions.some((action) => action.enabled)).toBe(true);
    expect(villageoise?.actions.filter((action) => !action.enabled).every((action) => action.why.length > 0)).toBe(true);
    const restored = restoreSave(campaign(), exportSave(discovered!));
    expect(dungeonDto(restored).npcs.npcs).toEqual(expect.arrayContaining([expect.objectContaining({
      npcId: 'villageoise', profileImage: villageoise?.profileImage,
    })]));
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
    expect(receptionist?.profileImage).toMatch(/^(\/pnj-assets\/Receptionist\/calm\/|\/images\/classes\/)/);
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

describe('contrats de guilde par rang', () => {
  function memberAtGuild() {
    const state = campaign();
    journey(state, CITY);
    applyGlobalAction(state, 'enter-town-location', { locationId: 'adventurers-guild' });
    command(state, 'world-guild', { step: 'join' });
    return state;
  }
  const guildActionsOf = (state: State) => dungeonDto(state).world.guild.actions;
  const accept = (state: State, id: string) => guildActionsOf(state).find((action) => action.payload?.step === 'accept' && action.payload?.contractId === id);

  /** Rejoue le premier contrat d'énquête en ville jusqu'à la remise. */
  function claimedRegistreContract() {
    const state = memberAtGuild();
    const id = 'registre-egare';
    command(state, 'world-guild', { step: 'accept', contractId: id });
    visit(state, 'city-streets');
    command(state, 'world-guild', { step: 'survey', contractId: id });
    applyGlobalAction(state, 'enter-town-location', { locationId: 'adventurers-guild' });
    const before = state.dungeon.gold;
    command(state, 'world-guild', { step: 'claim', contractId: id });
    return { state, id, paid: state.dungeon.gold - before };
  }

  it('montre les contrats du rang courant et du suivant, verrouille le combat, masque les autres', () => {
    const state = memberAtGuild();
    expect(accept(state, 'registre-egare')?.enabled).toBe(true);
    // Le contrat de capture est acceptable ; les autres contrats de combat restent refusés.
    expect(accept(state, 'cave-de-la-taverne')?.enabled).toBe(true);
    expect(accept(state, 'gobelins-du-bac')).toMatchObject({ enabled: false, disabledReason: 'Rang Éclaireur requis.' });
    expect(accept(state, 'toile-de-la-route')).toBeUndefined();
    state.surface.guild.renown = 3;
    expect(accept(state, 'toile-de-la-route')?.disabledReason).toMatch(/combat/);
    expect(accept(state, 'ronde-de-nuit')?.enabled).toBe(true);
    expect(accept(state, 'cultistes-sous-l-eglise')).toMatchObject({ enabled: false, disabledReason: 'Rang Vétéran requis.' });
  });

  it('ne paie pas un contrat de combat déjà ready dans une ancienne sauvegarde', () => {
    const state = memberAtGuild();
    state.surface.guild.contracts['toile-de-la-route'] = 'ready';
    const gold = state.dungeon.gold;
    const claim = guildActionsOf(state).find((action) =>
      action.payload?.step === 'claim' && action.payload?.contractId === 'toile-de-la-route');
    expect(claim).toMatchObject({ enabled: false, disabledReason: expect.stringMatching(/combat/) });
    expect(() => command(state, 'world-guild', {
      step: 'claim',
      contractId: 'toile-de-la-route',
    })).toThrow(/combat/);
    expect(state.surface.guild.contracts['toile-de-la-route']).toBe('ready');
    expect(state.dungeon.gold).toBe(gold);
  });

  it('ne paie pas un contrat de capture prêt sans monstre capturé (ancienne sauvegarde)', () => {
    const state = memberAtGuild();
    state.surface.guild.contracts['cave-de-la-taverne'] = 'ready';
    const gold = state.dungeon.gold;
    const claim = guildActionsOf(state).find((action) =>
      action.payload?.step === 'claim' && action.payload?.contractId === 'cave-de-la-taverne');
    expect(claim).toMatchObject({ enabled: false, disabledReason: expect.stringMatching(/Capture requise/) });
    expect(() => command(state, 'world-guild', {
      step: 'claim',
      contractId: 'cave-de-la-taverne',
    })).toThrow(/Capture requise/);
    expect(state.surface.guild.contracts['cave-de-la-taverne']).toBe('ready');
    expect(state.dungeon.gold).toBe(gold);
  });

  it('un contrat de ville ne se joue que dans son quartier, puis la remise est payée et mise en attente', () => {
    const state = memberAtGuild();
    const id = 'registre-egare';
    command(state, 'world-guild', { step: 'accept', contractId: id });
    expect(guildActionsOf(state).some((action) => action.payload?.step === 'survey')).toBe(false);
    visit(state, 'city-streets');
    expect(guildActionsOf(state).find((action) => action.payload?.step === 'survey')?.enabled).toBe(true);
    expect(state.city.history.some((entry) => entry.type === 'world-guild')).toBe(true);
    const { state: done, paid } = claimedRegistreContract();
    expect(paid).toBe(GUILD_CONTRACTS.find((contract) => contract.id === id)!.gold);
    expect(done.surface.guild.renown).toBe(1);
    expect(done.dialogue).toMatchObject({ status: 'SUSPENDED', targetNpcId: 'receptionist' });
    expect(done.dialogue!.turnIn!.choices.length).toBeGreaterThanOrEqual(5);
    expect(done.dialogue!.history.some((entry) => entry.speaker === state.player.name)).toBe(true);
    expect(done.dialogue!.history.some((entry) => entry.text.includes('Éclaireur'))).toBe(true);
    expect(dungeonDto(done).world.guild.pendingTurnIn).toBe(true);
  });

  it('parler à la Réceptionniste reprend la remise ; un seul choix, qui agit sur la relation', () => {
    const { state } = claimedRegistreContract();
    applyGlobalAction(state, 'start-dialogue', { npcId: 'receptionist' });
    const session = state.dialogue!;
    expect(session.status).toBe('ACTIVE');
    expect(dialogueDto(state, session).actions[0]!.id.startsWith('turnin:')).toBe(true);
    const before = getRelation(state, 'you', 'npc-receptionist')!.affinity;
    command(state, 'dialogue-action', { dialogueId: session.dialogueId, revision: session.revision, actionId: 'turnin:joke' });
    expect(getRelation(state, 'you', 'npc-receptionist')!.affinity).toBeGreaterThan(before);
    expect(state.dialogue!.turnIn).toBeNull();
    expect(dialogueDto(state, state.dialogue!).actions.some((action) => action.id.startsWith('turnin:'))).toBe(false);
    // La conversation est close après le choix : un second choix est impossible.
    expect(state.dialogue!.status).toBe('CLOSED');
    expect(() => command(state, 'dialogue-action', { dialogueId: session.dialogueId, revision: state.dialogue!.revision, actionId: 'turnin:joke' }))
      .toThrow(/conversation active/);
    expect(dungeonDto(state).world.guild.pendingTurnIn).toBe(false);
  });

  it('suspend la même remise par la croix ou par adieux, puis la reprend sans second paiement', () => {
    const { state, paid } = claimedRegistreContract();
    const first = state.dialogue!;
    const goldAfterClaim = state.dungeon.gold;
    const closedByCross = endDialogueCommand(state, { dialogueId: first.dialogueId });
    expect(closedByCross.dialogue).toMatchObject({ status: 'SUSPENDED', dialogueId: first.dialogueId });
    expect(state.dungeon.gold).toBe(goldAfterClaim);

    applyGlobalAction(state, 'start-dialogue', { npcId: 'receptionist' });
    expect(state.dialogue).toMatchObject({ status: 'ACTIVE', dialogueId: first.dialogueId });
    const active = state.dialogue!;
    command(state, 'dialogue-action', {
      dialogueId: active.dialogueId,
      revision: active.revision,
      actionId: 'end',
    });
    expect(state.dialogue).toMatchObject({ status: 'SUSPENDED', dialogueId: first.dialogueId });
    expect(state.dungeon.gold).toBe(goldAfterClaim);

    applyGlobalAction(state, 'start-dialogue', { npcId: 'receptionist' });
    const resumed = state.dialogue!;
    expect(resumed.dialogueId).toBe(first.dialogueId);
    command(state, 'dialogue-action', {
      dialogueId: resumed.dialogueId,
      revision: resumed.revision,
      actionId: `turnin:${resumed.turnIn!.choices[0]!.id}`,
    });
    expect(state.dungeon.gold).toBe(goldAfterClaim);
    expect(paid).toBeGreaterThan(0n);
    expect(state.dialogue!.turnIn).toBeNull();
  });

  it('une remise en attente survit à la sauvegarde', () => {
    const { state } = claimedRegistreContract();
    const restored = restoreSave(campaign(), exportSave(state));
    expect(restored.dialogue?.status).toBe('SUSPENDED');
    expect(restored.dialogue?.turnIn?.choices.map((choice) => choice.id)).toEqual(state.dialogue!.turnIn!.choices.map((choice) => choice.id));
    expect(dungeonDto(restored).world.guild.pendingTurnIn).toBe(true);
  });

  it('annule les conséquences relationnelles si une remise échoue après le premier effet', () => {
    const { state } = claimedRegistreContract();
    applyGlobalAction(state, 'start-dialogue', { npcId: 'receptionist' });
    const session = state.dialogue!;
    const before = exportSave(state);
    const nextId = state.nextId;
    state.nextId = () => { throw new Error('panne de remise'); };

    expect(() => command(state, 'dialogue-action', {
      dialogueId: session.dialogueId,
      revision: session.revision,
      actionId: 'turnin:joke',
    })).toThrow(/panne/);

    state.nextId = nextId;
    expect(exportSave(state)).toBe(before);
    expect(state.dialogue?.status).toBe('ACTIVE');
    expect(state.dialogue?.turnIn?.choices.length).toBeGreaterThan(0);
  });

  it('revalide la disponibilité de la Réceptionniste avant un choix de remise', () => {
    const { state } = claimedRegistreContract();
    applyGlobalAction(state, 'start-dialogue', { npcId: 'receptionist' });
    const session = state.dialogue!;
    state.npcs = { deadIds: ['receptionist'] } as never;

    expect(() => command(state, 'dialogue-action', {
      dialogueId: session.dialogueId,
      revision: session.revision,
      actionId: 'turnin:joke',
    })).toThrow(/décédé/);

    expect(state.dialogue?.status).toBe('ACTIVE');
    expect(state.dialogue?.turnIn?.choices.length).toBeGreaterThan(0);
  });

  it('ne bloque pas une autre conversation ; la remise attend dans la file puis reprend', () => {
    const { state } = claimedRegistreContract();
    applyGlobalAction(state, 'start-dialogue', { npcId: 'harsk' });
    expect(state.dialogue).toMatchObject({ status: 'ACTIVE', targetNpcId: 'harsk' });
    // La remise écartée reste en file, jamais écrasée, et reprend après la clôture.
    expect(state.dialogueQueue?.map((queued) => queued.targetNpcId)).toEqual(['receptionist']);
    const ended = endDialogueCommand(state, { dialogueId: state.dialogue!.dialogueId });
    expect(state.dialogue).toMatchObject({ status: 'SUSPENDED', targetNpcId: 'receptionist' });
    expect(ended.dialogue?.dialogueId).toBe(state.dialogue!.dialogueId);
    expect(dungeonDto(state).world.guild.pendingTurnIn).toBe(true);
  });

  it('ne perd pas une remise quand une autre conversation est active', () => {
    const state = memberAtGuild();
    command(state, 'world-guild', { step: 'accept', contractId: 'registre-egare' });
    visit(state, 'city-streets');
    command(state, 'world-guild', { step: 'survey', contractId: 'registre-egare' });
    applyGlobalAction(state, 'enter-town-location', { locationId: 'adventurers-guild' });
    applyGlobalAction(state, 'start-dialogue', { npcId: 'harsk' });
    expect(state.dialogue).toMatchObject({ status: 'ACTIVE', targetNpcId: 'harsk' });

    command(state, 'world-guild', { step: 'claim', contractId: 'registre-egare' });

    expect(state.dialogue).toMatchObject({ status: 'ACTIVE', targetNpcId: 'harsk' });
    expect(state.dialogueQueue?.map((queued) => queued.turnIn?.contractId)).toEqual(['registre-egare']);
    expect(dungeonDto(state).world.guild.pendingTurnIn).toBe(true);
    endDialogueCommand(state, { dialogueId: state.dialogue!.dialogueId });
    expect(state.dialogue).toMatchObject({ status: 'SUSPENDED', targetNpcId: 'receptionist' });
  });

  it.each(['execute', 'capture', 'recruit'] as const)('reprend deux rapports puis un troisième au comptoir après %s', choice => {
    const { state } = claimedRegistreContract();
    const guild = 'adventurers-guild';
    const enter = (game: State) => applyGlobalAction(game, 'enter-town-location', { locationId: guild });
    state.surface.guild.renown = 3;
    command(state, 'world-guild', { step: 'accept', contractId: 'ronde-de-nuit' });
    visit(state, 'city-streets');
    command(state, 'world-guild', { step: 'survey', contractId: 'ronde-de-nuit' });
    enter(state);
    command(state, 'world-guild', { step: 'claim', contractId: 'ronde-de-nuit' });
    const reports = [state.dialogue!, state.dialogueQueue![0]!].map(session => structuredClone(session.turnIn!));
    expect(dungeonDto(state).world.guild.counter).toBeUndefined();
    if (choice === 'execute') {
      applyGlobalAction(state, 'start-dialogue', { npcId: 'receptionist' });
      const { dialogueId, revision } = state.dialogue!;
      command(state, 'dialogue-action', { dialogueId, revision, actionId: 'attack' });
    } else applyGlobalAction(state, 'urban-start', { npcId: 'receptionist' });
    const battle = state.urbanBattle!;
    const enemy = battle.battle.actors.find(actor => actor.id === 'npc-receptionist')!;
    if (choice === 'recruit') enemy.lust = enemy.maxLust - 1;
    else enemy.hp = 1;
    applyGlobalAction(state, 'urban-action', { battleId: battle.id, round: battle.battle.round,
      turnIndex: battle.battle.turnIndex, action: choice === 'recruit' ? 'lust-impulse' : 'simple-attack' });
    expect(battle.phase).toBe('awaiting-resolution');
    applyGlobalAction(state, 'urban-resolve', { battleId: battle.id, revision: 1, choice });
    applyGlobalAction(state, 'urban-leave');
    const restored = restoreSave(campaign(), exportSave(state));
    expect(dungeonDto(restored).world.guild.counter).toBeUndefined();
    enter(restored);
    expect(() => applyGlobalAction(restored, 'start-dialogue', { npcId: 'receptionist' })).toThrow();
    const relation = structuredClone(getRelation(restored, 'you', 'npc-receptionist'));
    const finish = (report: typeof reports[number]) => {
      const counter = dungeonDto(restored).world.guild.counter!;
      expect(counter.contractId).toBe(report.contractId);
      expect(counter.actions.map(action => action.label)).toEqual(report.choices.map(c => c.label));
      const gold = restored.dungeon.gold;
      const renown = restored.surface.guild.renown;
      const payload = counter.actions[1]!.payload!;
      expect(() => command(restored, 'world-guild', { ...payload, dialogueId: 'autre' })).toThrow();
      command(restored, 'world-guild', payload);
      expect(() => command(restored, 'world-guild', payload)).toThrow();
      expect(dungeonDto(restored).world.guild.counterReply).toContain(report.choices[1]!.lines[0]!.text);
      expect(restored.dungeon.gold).toBe(gold);
      expect(restored.surface.guild.renown).toBe(renown);
      expect(restored.dialogue?.status).not.toBe('ACTIVE');
    };
    reports.forEach(finish);
    expect(dungeonDto(restored).world.guild.pendingTurnIn).toBe(false);
    const contractId = 'pli-du-comptoir';
    command(restored, 'world-guild', { step: 'accept', contractId });
    journey(restored, 'comptoir-des-invoques');
    command(restored, 'world-guild', { step: 'survey', contractId });
    journey(restored, CITY);
    enter(restored);
    const gold = restored.dungeon.gold;
    command(restored, 'world-guild', { step: 'claim', contractId });
    expect(restored.dungeon.gold - gold).toBe(40n);
    expect(restored.surface.guild.renown).toBe(5);
    finish(restored.dialogue!.turnIn!);
    expect(dungeonDto(restored).world.guild.pendingTurnIn).toBe(false);
    expect(getRelation(restored, 'you', 'npc-receptionist')).toEqual(relation);
    expect(restored.surface.capturedMonster ?? null).toBeNull();
  });

  it('plusieurs remises successives : or exact et une seule conversation à la fois', () => {
    const state = memberAtGuild();
    // L'or est mesuré par remise : une éventuelle amende d'événement de rue ne fausse pas le bilan.
    let beforeClaim: bigint;
    command(state, 'world-guild', { step: 'accept', contractId: 'registre-egare' });
    visit(state, 'city-streets');
    command(state, 'world-guild', { step: 'survey', contractId: 'registre-egare' });
    applyGlobalAction(state, 'enter-town-location', { locationId: 'adventurers-guild' });
    beforeClaim = state.dungeon.gold;
    command(state, 'world-guild', { step: 'claim', contractId: 'registre-egare' });
    expect(state.dungeon.gold - beforeClaim).toBe(35n);
    expect(state.surface.guild.renown).toBe(1);
    expect(state.dialogue).toMatchObject({ status: 'SUSPENDED', targetNpcId: 'receptionist' });
    // La deuxième remise pousse la première dans la file : jamais d'écrasement.
    state.surface.guild.renown = 3;
    command(state, 'world-guild', { step: 'accept', contractId: 'ronde-de-nuit' });
    visit(state, 'city-streets');
    command(state, 'world-guild', { step: 'survey', contractId: 'ronde-de-nuit' });
    applyGlobalAction(state, 'enter-town-location', { locationId: 'adventurers-guild' });
    beforeClaim = state.dungeon.gold;
    command(state, 'world-guild', { step: 'claim', contractId: 'ronde-de-nuit' });
    expect(state.dungeon.gold - beforeClaim).toBe(75n);
    expect(state.surface.guild.renown).toBe(4);
    expect(state.dialogue).toMatchObject({ status: 'SUSPENDED', targetNpcId: 'receptionist' });
    expect(state.dialogue!.turnIn?.contractId).toBe('registre-egare');
    expect(state.dialogueQueue?.map((queued) => queued.turnIn?.contractId)).toEqual(['ronde-de-nuit']);

    command(state, 'world-guild', { step: 'accept', contractId: 'pli-du-comptoir' });
    journey(state, 'comptoir-des-invoques');
    command(state, 'world-guild', { step: 'survey', contractId: 'pli-du-comptoir' });
    journey(state, CITY);
    applyGlobalAction(state, 'enter-town-location', { locationId: 'adventurers-guild' });
    beforeClaim = state.dungeon.gold;
    command(state, 'world-guild', { step: 'claim', contractId: 'pli-du-comptoir' });
    expect(state.dungeon.gold - beforeClaim).toBe(40n);
    expect(state.surface.guild.renown).toBe(5);
    expect(state.dialogue!.turnIn?.contractId).toBe('registre-egare');
    expect(state.dialogueQueue?.map((queued) => queued.turnIn?.contractId))
      .toEqual(['ronde-de-nuit', 'pli-du-comptoir']);

    applyGlobalAction(state, 'start-dialogue', { npcId: 'receptionist' });
    expect(state.dialogue!.turnIn?.contractId).toBe('registre-egare');
    expect(state.dialogueQueue?.map((queued) => queued.turnIn?.contractId))
      .toEqual(['ronde-de-nuit', 'pli-du-comptoir']);

    const completed: string[] = [];
    for (const expectedContractId of ['registre-egare', 'ronde-de-nuit', 'pli-du-comptoir']) {
      const session = state.dialogue!;
      expect(session.status).toBe('ACTIVE');
      expect(session.turnIn?.contractId).toBe(expectedContractId);
      expect([session, ...(state.dialogueQueue ?? [])].filter((entry) => entry.status === 'ACTIVE')).toHaveLength(1);
      const choice = session.turnIn?.choices[0];
      expect(choice).toBeDefined();
      completed.push(session.turnIn!.contractId);
      command(state, 'dialogue-action', {
        dialogueId: session.dialogueId,
        revision: session.revision,
        actionId: `turnin:${choice!.id}`,
      });
      const contracts = [state.dialogue, ...(state.dialogueQueue ?? [])]
        .flatMap((entry) => entry?.turnIn?.contractId ?? []);
      expect(new Set(contracts).size).toBe(contracts.length);
      if (expectedContractId !== 'pli-du-comptoir') {
        applyGlobalAction(state, 'start-dialogue', { npcId: 'receptionist' });
      }
    }
    expect(completed).toEqual(['registre-egare', 'ronde-de-nuit', 'pli-du-comptoir']);
    expect(state.dialogue?.status).toBe('CLOSED');
    expect(state.dialogueQueue ?? []).toHaveLength(0);
  });

  it('préserve A avant B et C quand Harsk ouvre puis ferme un autre dialogue', () => {
    const state = memberAtGuild();
    const goldBefore = state.dungeon.gold;

    command(state, 'world-guild', { step: 'accept', contractId: 'registre-egare' });
    visit(state, 'city-streets');
    command(state, 'world-guild', { step: 'survey', contractId: 'registre-egare' });
    applyGlobalAction(state, 'enter-town-location', { locationId: 'adventurers-guild' });
    command(state, 'world-guild', { step: 'claim', contractId: 'registre-egare' });

    state.surface.guild.renown = 3;
    command(state, 'world-guild', { step: 'accept', contractId: 'ronde-de-nuit' });
    visit(state, 'city-streets');
    command(state, 'world-guild', { step: 'survey', contractId: 'ronde-de-nuit' });
    applyGlobalAction(state, 'enter-town-location', { locationId: 'adventurers-guild' });
    command(state, 'world-guild', { step: 'claim', contractId: 'ronde-de-nuit' });

    command(state, 'world-guild', { step: 'accept', contractId: 'pli-du-comptoir' });
    journey(state, 'comptoir-des-invoques');
    command(state, 'world-guild', { step: 'survey', contractId: 'pli-du-comptoir' });
    journey(state, CITY);
    applyGlobalAction(state, 'enter-town-location', { locationId: 'adventurers-guild' });
    command(state, 'world-guild', { step: 'claim', contractId: 'pli-du-comptoir' });

    const goldAfterClaims = state.dungeon.gold;
    expect(goldAfterClaims).toBeGreaterThan(goldBefore);
    expect(state.dialogue?.turnIn?.contractId).toBe('registre-egare');
    expect(state.dialogueQueue?.map((session) => session.turnIn?.contractId))
      .toEqual(['ronde-de-nuit', 'pli-du-comptoir']);

    applyGlobalAction(state, 'start-dialogue', { npcId: 'harsk' });
    expect(state.dialogue).toMatchObject({ status: 'ACTIVE', targetNpcId: 'harsk' });
    expect(state.dialogueQueue?.map((session) => session.turnIn?.contractId))
      .toEqual(['registre-egare', 'ronde-de-nuit', 'pli-du-comptoir']);
    endDialogueCommand(state, { dialogueId: state.dialogue!.dialogueId });
    expect(state.dialogue).toMatchObject({ status: 'SUSPENDED', targetNpcId: 'receptionist' });
    expect(state.dialogue!.turnIn?.contractId).toBe('registre-egare');

    const completed: string[] = [];
    for (const expected of ['registre-egare', 'ronde-de-nuit', 'pli-du-comptoir']) {
      applyGlobalAction(state, 'start-dialogue', { npcId: 'receptionist' });
      const session = state.dialogue!;
      expect(session.status).toBe('ACTIVE');
      expect(session.turnIn?.contractId).toBe(expected);
      expect([session, ...(state.dialogueQueue ?? [])].filter((entry) => entry.status === 'ACTIVE')).toHaveLength(1);
      const choice = session.turnIn!.choices[0]!;
      command(state, 'dialogue-action', {
        dialogueId: session.dialogueId,
        revision: session.revision,
        actionId: `turnin:${choice.id}`,
      });
      completed.push(expected);
      const pending = [state.dialogue, ...(state.dialogueQueue ?? [])]
        .flatMap((entry) => entry?.turnIn?.contractId ?? []);
      expect(new Set(pending).size).toBe(pending.length);
    }

    expect(completed).toEqual(['registre-egare', 'ronde-de-nuit', 'pli-du-comptoir']);
    expect(state.dialogueQueue ?? []).toHaveLength(0);
    expect(state.dungeon.gold).toBe(goldAfterClaims);
  });

  it('une file de remises en attente survit à la sauvegarde', () => {
    const { state } = claimedRegistreContract();
    applyGlobalAction(state, 'start-dialogue', { npcId: 'harsk' });
    expect(state.dialogueQueue?.map((queued) => queued.targetNpcId)).toEqual(['receptionist']);
    const restored = restoreSave(campaign(), exportSave(state));
    expect(restored.dialogueQueue?.map((queued) => queued.targetNpcId)).toEqual(['receptionist']);
    // Une session ACTIVE n'est jamais réactivée au chargement : elle repart en pause.
    expect(restored.dialogue).toMatchObject({ status: 'SUSPENDED', targetNpcId: 'harsk' });
    endDialogueCommand(restored, { dialogueId: restored.dialogue!.dialogueId });
    expect(restored.dialogue).toMatchObject({ status: 'SUSPENDED', targetNpcId: 'receptionist' });
  });

  it('une exception après le versement d’or restaure toute l’activité du monde', () => {
    const state = memberAtGuild();
    command(state, 'world-guild', { step: 'accept', contractId: 'registre-egare' });
    visit(state, 'city-streets');
    command(state, 'world-guild', { step: 'survey', contractId: 'registre-egare' });
    applyGlobalAction(state, 'enter-town-location', { locationId: 'adventurers-guild' });
    const before = exportSave(state);
    // Panne simulée au cœur de la remise (ouverture de conversation), APRÈS le versement d'or.
    const nextId = state.nextId;
    state.nextId = () => { throw new Error('panne d’écriture'); };
    expect(() => command(state, 'world-guild', { step: 'claim', contractId: 'registre-egare' })).toThrow(/panne/);
    state.nextId = nextId;
    // Or, temps, renommée, contrats et dialogue : tout est restauré, rien de consommé.
    expect(exportSave(state)).toBe(before);
    command(state, 'world-guild', { step: 'claim', contractId: 'registre-egare' });
    expect(state.dialogue).toMatchObject({ status: 'SUSPENDED', targetNpcId: 'receptionist' });
  });

  it('chaque contrat jouable a ses textes, sa scène de remise et se résout de bout en bout', () => {
    const combat = new Set(['Extermination', 'Purge', 'Chasse', 'Traque']);
    const planned = new Set(PLANNED_GUILD_CONTRACTS.map((contract) => contract.id));
    const forward: Record<string, string[]> = {
      [FERRY]: [FERRY],
      'comptoir-des-invoques': ['comptoir-des-invoques'],
      [STONE]: [FERRY, STONE],
      'hameau-de-la-bete': [FERRY, STONE, 'hameau-de-la-bete'],
    };
    const back: Record<string, string[]> = {
      [FERRY]: [CITY],
      'comptoir-des-invoques': [CITY],
      [STONE]: [FERRY, CITY],
      'hameau-de-la-bete': [STONE, FERRY, CITY],
    };
    for (const contract of GUILD_CONTRACTS) {
      if (planned.has(contract.id) || combat.has(contract.category)) continue;
      const text = GUILD_MISSION_TEXTS[contract.id];
      expect(text, `textes de mission de ${contract.id}`).toBeDefined();
      const state = memberAtGuild();
      state.surface.guild.renown = contract.renown;
      if (contract.place === STONE || contract.place === 'hameau-de-la-bete') {
        state.surface.investigation.stage = 'confirmed';
      }
      command(state, 'world-guild', { step: 'accept', contractId: contract.id });
      expect(state.city.history.some((entry) => entry.type === 'world-guild' &&
        entry.message.includes(npcDefinitionById(text!.giverId)!.name)), `briefing de ${contract.id}`).toBe(true);
      if (contract.district) visit(state, contract.district);
      else for (const stop of forward[contract.place] ?? []) journey(state, stop);
      command(state, 'world-guild', { step: 'survey', contractId: contract.id });
      for (const stop of back[contract.place] ?? []) journey(state, stop);
      applyGlobalAction(state, 'enter-town-location', { locationId: 'adventurers-guild' });
      const before = state.dungeon.gold;
      const renownBefore = state.surface.guild.renown;
      command(state, 'world-guild', { step: 'claim', contractId: contract.id });
      expect(state.dungeon.gold - before, `or de ${contract.id}`).toBe(contract.gold);
      expect(state.surface.guild.renown - renownBefore, `renommée de ${contract.id}`).toBe(1);
      expect(state.city.history.some((entry) => entry.type === 'world-guild' &&
        entry.message.includes(npcDefinitionById(text!.giverId)!.name) && entry.day === state.day), `journal de remise de ${contract.id}`).toBe(true);
      expect(state.dialogue, `remise de ${contract.id}`).toMatchObject({ status: 'SUSPENDED', targetNpcId: 'receptionist' });
      expect(state.dialogue!.turnIn?.contractId, `scène de ${contract.id}`).toBe(contract.id);
    }
  });

  it('les contrats prévus sont grisés, jamais acceptables, et n’apparaissent qu’au bon rang', () => {
    const state = memberAtGuild();
    const previews = () => guildActionsOf(state).filter((action) => action.payload?.step === 'preview');
    expect(previews()).toHaveLength(0);
    state.surface.guild.renown = 6;
    expect(previews().map((action) => action.payload?.contractId).sort()).toEqual(['crocs-brises', 'ruines-de-yozakura', 'val-putride']);
    expect(previews().every((action) => !action.enabled && action.disabledReason === 'Rang Maître des Marches requis.')).toBe(true);
    state.surface.guild.renown = 10;
    expect(previews().find((action) => action.payload?.contractId === 'ruines-de-yozakura')?.disabledReason).toMatch(/Yozakura/);
    expect(() => command(state, 'world-guild', { step: 'preview', contractId: 'ruines-de-yozakura' })).toThrow(/Yozakura/);
    expect(() => command(state, 'world-guild', { step: 'accept', contractId: 'ruines-de-yozakura' })).toThrow(/indisponible/);
  });

  it('le rang vient de GUILD_RANKS, avec prochain palier, et le journal porte le commanditaire et le conseil', () => {
    const state = memberAtGuild();
    expect(dungeonDto(state).world.guild).toMatchObject({ rank: 'Aspirant', nextRank: { title: 'Éclaireur', renown: 1 } });
    state.surface.guild.renown = 3;
    expect(dungeonDto(state).world.guild).toMatchObject({ rank: 'Pisteur', nextRank: { title: 'Vétéran', renown: 6 } });
    state.surface.guild.renown = 10;
    expect(dungeonDto(state).world.guild).toMatchObject({ rank: 'Maître des Marches', nextRank: null });
    command(state, 'world-guild', { step: 'accept', contractId: 'registre-egare' });
    const entry = dungeonDto(state).world.journal.find((quest) => quest.id === 'registre-egare')!;
    expect(entry.giver).toBeTruthy();
    expect(entry.hint).toMatch(/Ino/);
    expect(entry.reward).toContain('35');
  });
});
