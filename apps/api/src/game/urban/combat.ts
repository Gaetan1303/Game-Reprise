import { sinPayment } from '../sins/payment.js';
import { spellPayment } from '../soul/spellbook.js';
import { usePower } from '../soul/resources.js';
import { outcomeOf, resolutionPhaseActions, urbanDutyAllowed, normalizePactFlow } from './registry.js';
import type { PactFlow } from './registry.js';
import { createBattle, BattleSim, MAX_BATTLE_ROUNDS, type BattleState } from '../../../../../packages/sim/src/battleSim.js';
import { SeededRandom } from '../../../../../packages/sim/src/rng/seeded.js';
import { World, type WorldSnapshot } from '../../../../../packages/sim/src/world.js';
import { raidSpellbook, combatSpellBonusPercent, combatSpellPreview } from '../soul/spellbook.js';
import { heritageBattleModifiers, heritagePercentBonus } from '../soul/heritages.js';
import { resistanceAdjusted, effectiveControlResistance, effectiveResistance } from '../../../../../packages/domain/src/models.js';
import { spellRequiresTargetMana, type SpellDef } from '../../../../../packages/content/src/spells.js';
import { grantTaint, sinBreakMagnitude, sinCorrectionDamage, sinCorrectionMarks, sinCombatDamagePercent } from '../sins/engine.js';
import { SIN_TAINT_GAINS } from '../../../../../packages/content/src/sins.js';
import { itemFor } from '../../../../../packages/content/src/items.js';
import { npcDefinitionById } from '../../../../../packages/content/src/npcs.js';
import { monsters } from '../../../../../packages/content/src/monsters.js';
import { CITY, GUILD_CONTRACTS, HOME } from '../../../../../packages/content/src/worldMap.js';
import { heroClassArtwork } from '../../../../../packages/content/src/portraits.js';
import { slaveAlly } from '../systems/allies.js';
import { activeHeroEquipment, heroEquipmentBonus, shadowStrikeDamage } from '../systems/hero.js';
import { lustImpulseProfile, simpleAttackProfile } from '../systems/universalAttacks.js';
import { SHADOW_STRIKE_ENERGY_COST } from '../state/definitions.js';
import { MANA_PHIAL_ID, PLAYER_MANA_CAP } from '../state/definitions.js';
import { useConsumableCommand } from '../commands/market.js';
import { npcAccessReason, openCurrentPlace } from '../world/navigation.js';
import { npcPortrait } from '../npc/assets.js';
import { contextForLocation, SOCIAL_CONTEXTS } from '../relations/context.js';
import { pushCityLog } from '../city/state.js';
import { runInTransaction } from '../state/rollback.js';
import { interruptForBattle } from '../dialogue/state.js';
import {
  isTsunadeMarraineArcActive,
  isTsunadeMarraineQuestBattleReady,
  noteTsunadeMarraineBattleOutcome,
  reconcileTsunadeMarrainePresence,
  resumeTsunadeDialogueAfterBattle,
} from '../quests/tsunadeDebtBattle.js';
import { isCharacterOnMission } from '../missions/runtime.js';
import type { GameState } from '../state/types.js';

export type UrbanCause = 'attack' | 'hostile-dialogue' | 'suspicion' | 'theft' | 'infiltration' | 'quest' | 'duel';
const URBAN_HERO_ACTOR_ID = 'urban-hero';
export interface UrbanBattle {
  id: string;
  /** PNJ adverse (combat urbain ordinaire) ; `null` pour un contrat de capture. */
  npcId: string | null;
  /** Monstre du catalogue adverse (contrat de capture) ; `null` sinon. */
  monsterId: string | null;
  /** Contrat de guilde relié au combat de capture ; `null` sinon. */
  contractId: string | null;
  companionId: string | null;
  cause: UrbanCause;
  locationId: string;
  witnesses: number;
  battle: BattleState;
  world: WorldSnapshot;
  rng: number[];
  lastSpellAt: Record<string, number>;
  result: 'victory' | 'defeat' | 'fled' | 'stalemate' | null;
  phase?: 'fighting' | 'awaiting-resolution' | 'resolved';
  detail?: 'hp-victory' | 'lust-victory' | 'defeat' | 'fled' | 'stalemate' | null;
  receiptId?: string;
  legacyVictory?: true;
  /** Parcours de recrutement par pacte en cours (victoire LUST) ; null sinon. */
  pact?: PactFlow | null;
  consequencesApplied: boolean;
  log: string[];
}

function availableCompanion(state: GameState, id: string) {
  const slave = state.dungeon.slaves.get(id);
  const ally = slave ? slaveAlly(slave) : null;
  return slave && urbanDutyAllowed(state, slave.characterId, 'escort') && ally && ally.hp > 0 && slave.job === 'idle' &&
    !isCharacterOnMission(state, slave.characterId ?? slave.id) ? { slave, ally } : null;
}

export function urbanCompanions(state: GameState) {
  return [...state.dungeon.slaves.values()].map(slave => ({
    id: slave.id, name: slave.name,
    available: availableCompanion(state, slave.id) !== null,
    selected: state.urbanCompanionId === slave.id,
  }));
}

export function urbanCompanionReady(state: GameState): boolean {
  return typeof state.urbanCompanionId === 'string' && availableCompanion(state, state.urbanCompanionId) !== null;
}

export function selectUrbanCompanion(state: GameState, rawId: unknown): void {
  if (state.surface.position !== 'helliyard' || state.surface.travel !== null || state.urbanBattle) throw new Error('Choisissez votre accompagnateur à Helliyard.');
  if (rawId === null) { state.urbanCompanionId = null; return; }
  if (typeof rawId !== 'string' || availableCompanion(state, rawId) === null) throw new Error('Cet esclave est indisponible.');
  state.urbanCompanionId = rawId;
}

/**
 * Raison pour laquelle un combat urbain contre `npcId` est impossible maintenant, ou `null`.
 * Source unique : le bouton du DTO, la commande `urban-start`, le dialogue hostile et les
 * déclencheurs d'incident l'utilisent tous, pour qu'un bouton affiché corresponde toujours
 * à une commande acceptée.
 */
export function urbanBattleBlockReason(state: GameState, npcId: string, cause?: UrbanCause): string | null {
  if (!state.setupComplete || state.activeRaid || state.urbanBattle || state.surface.travel || state.city?.pendingEvent) {
    return 'Un autre événement est en cours.';
  }
  if (state.surface.position === 'helliyard') return 'Le combat urbain se déroule en ville ou au village.';
  const definition = npcDefinitionById(npcId);
  if (!definition) return 'PNJ inconnu.';
  if (npcId === 'marraine' && isTsunadeMarraineArcActive(state)) {
    if (cause !== 'quest') return 'Kuroba Marraine ne peut être affrontée que dans la machine de quête.';
    if (!isTsunadeMarraineQuestBattleReady(state)) return 'Le duel de Kuroba n’est pas au checkpoint prévu.';
  }
  if (npcId === 'marraine' && cause === 'quest' && !isTsunadeMarraineQuestBattleReady(state)) {
    return 'Le duel de Kuroba n’est pas au checkpoint prévu.';
  }
  // Les habitants découverts ont déjà un rang, une force mentale et un charisme.
  // La résolution du combat exige leur identité persistante dans cette partie.
  if (definition.assetDiscovered && state.dungeon.characters.get('npc-' + npcId)?.originNpcId !== npcId) {
    return 'Personnage absent de cette partie.';
  }
  const access = npcAccessReason(state, npcId);
  if (access) return access;
  return null;
}

function allySeed(selected: NonNullable<ReturnType<typeof availableCompanion>>) {
  return {
    id: selected.slave.id, name: selected.slave.name, kind: 'ally' as const, side: 'dungeon' as const,
    ...(selected.ally.image ? { image: selected.ally.image } : {}),
    hp: selected.ally.hp, maxHp: selected.ally.maxHp, attack: selected.ally.damage,
    combatStyle: 'physical' as const, lustAttack: 0, resistances: selected.ally.resistances,
    statuses: selected.ally.statuses, tags: selected.ally.traits,
    initiative: selected.slave.stats.agility ?? undefined,
  };
}

export function startUrbanBattle(state: GameState, rawNpcId: unknown, cause: UrbanCause = 'attack', options: { preserveDialogue?: boolean } = {}): UrbanBattle {
  const npcId = typeof rawNpcId === 'string' ? rawNpcId : '';
  const blocked = urbanBattleBlockReason(state, npcId, cause);
  if (blocked) throw new Error(blocked);
  const npc = npcDefinitionById(npcId)!;
  const companionId = urbanCompanionReady(state) ? state.urbanCompanionId! : null;
  const selected = companionId === null ? null : availableCompanion(state, companionId);
  const locationId = state.surface.service ?? state.surface.district ?? state.surface.position;
  const witnesses = state.dialogue?.targetNpcId === npcId
    ? SOCIAL_CONTEXTS[state.dialogue.contextType].witnesses
    : contextForLocation(locationId).witnesses;
  const world = new World({ next: () => state.nextId() });
  const rng = new SeededRandom(state.idSequence() + state.day * 137 + state.clockTick());
  const id = state.nextId();
  const heroHp = 50 + state.player.level * 10 + state.player.stats.strength * 2 + heroEquipmentBonus(state).defenseHp;
  const heroActor = {
    id: URBAN_HERO_ACTOR_ID, name: state.player.name, kind: 'ally' as const, side: 'dungeon' as const,
    image: state.player.customPortraitUrl ?? heroClassArtwork(state.player.originId ?? 'dimensional-architect'),
    hp: heroHp, maxHp: heroHp, attack: 0, combatStyle: 'physical' as const,
    lustAttack: 0, resistances: { damage: 0, lust: 0, control: 0 }, initiative: 0,
  };
  const battle = createBattle(id, locationId, [
    ...(selected ? [allySeed(selected)] : [heroActor]),
    {
      id: `npc-${npcId}`, name: npc.name, kind: 'raider', side: 'invader',
      ...(npcPortrait(npcId, 'calm') ? { image: npcPortrait(npcId, 'calm')! } : {}),
      hp: 30 + 10 * npc.rank + 3 * npc.ment, maxHp: 30 + 10 * npc.rank + 3 * npc.ment,
      attack: 4 + 2 * npc.rank + npc.cha, combatStyle: npc.ment > npc.cha ? 'arcane' : 'physical',
      lustAttack: 0, resistances: { damage: 0, lust: 0, control: 0 },
      initiative: npc.rank + Math.floor(npc.cha / 2),
    },
  ], rng, { id: 'lord', name: state.player.name });
  battle.urbanNpc = true;
  if (selected === null) {
    // The hero is represented as a defender so incoming attacks can reduce his
    // HP; his actions still use the Lord turn and the normal urban controls.
    battle.turnOrder = battle.turnOrder.filter(actorId => actorId !== URBAN_HERO_ACTOR_ID);
    battle.turnIndex = 0;
  }
  const npcActor = battle.actors.find(actor => actor.id === `npc-${npcId}`)!;
  npcActor.mana = npc.ment;
  npcActor.maxMana = npc.ment;
  const sim = new BattleSim(world, rng, heritageBattleModifiers(state));
  sim.begin(battle);
  const urban: UrbanBattle = { id, npcId, monsterId: null, contractId: null, companionId, cause, locationId, witnesses, battle,
    world: world.snapshot(), rng: rng.snapshot(), lastSpellAt: {}, result: null, consequencesApplied: false,
    log: [selected ? `${state.player.name} et ${selected.slave.name} affrontent ${npc.name}.` : `${state.player.name} affronte ${npc.name} seul.`] };
  state.urbanBattle = urban;
  interruptForBattle(state, options.preserveDialogue === true);
  state.activeView = 'urban-combat';
  finishUrbanBattle(state, urban);
  return urban;
}

/** Identifiant de l'acteur adverse dans le BattleSim, selon le type de combat. */
export function enemyActorId(urban: UrbanBattle): string {
  return urban.monsterId !== null ? `monster-${urban.monsterId}` : `npc-${urban.npcId}`;
}

/**
 * Raison pour laquelle la rencontre du contrat de capture ne peut pas être lancée
 * maintenant, ou `null`. Le bouton de la guilde et la commande de lancement
 * partagent cette source unique : un bouton affiché reste toujours jouable.
 */
export function contractBattleBlockReason(state: GameState, rawContractId: unknown): string | null {
  const contractId = typeof rawContractId === 'string' ? rawContractId : '';
  const contract = GUILD_CONTRACTS.find((entry) => entry.id === contractId);
  if (!contract?.captureMonsterId || !monsters.some((monster) => monster.id === contract.captureMonsterId)) {
    return 'Ce contrat ne prévoit pas de capture.';
  }
  if (state.surface.guild.contracts[contractId] !== 'active') return 'Ce contrat n’est pas actif.';
  if (!state.setupComplete || state.activeRaid || state.urbanBattle || state.surface.travel || state.city?.pendingEvent) {
    return 'Un autre événement est en cours.';
  }
  if (state.surface.position !== CITY || state.surface.district !== contract.district) {
    return 'Rendez-vous sur les lieux du contrat.';
  }
  if (!urbanCompanionReady(state)) return 'Choisissez un esclave accompagnateur disponible à Helliyard.';
  return null;
}

/**
 * Lance la rencontre du contrat de capture : même écran, mêmes tours et mêmes sorts
 * que le combat urbain, mais l'adversaire vient du catalogue de monstres et
 * n'est jamais inscrit au registre des habitants.
 */
export function startContractBattle(state: GameState, rawContractId: unknown): UrbanBattle {
  const contractId = typeof rawContractId === 'string' ? rawContractId : '';
  const blocked = contractBattleBlockReason(state, contractId);
  if (blocked) throw new Error(blocked);
  const contract = GUILD_CONTRACTS.find((entry) => entry.id === contractId)!;
  const definition = monsters.find((monster) => monster.id === contract.captureMonsterId)!;
  const companionId = state.urbanCompanionId!;
  const selected = availableCompanion(state, companionId)!;
  const locationId = state.surface.service ?? state.surface.district;
  const world = new World({ next: () => state.nextId() });
  const rng = new SeededRandom(state.idSequence() + state.day * 137 + state.clockTick());
  const id = state.nextId();
  const battle = createBattle(id, locationId, [
    allySeed(selected),
    {
      id: `monster-${definition.id}`, name: definition.title, kind: 'raider', side: 'invader',
      image: definition.image,
      hp: definition.hp, maxHp: definition.hp, attack: Math.max(1, definition.attack),
      combatStyle: definition.combatStyle, lustAttack: definition.lustAttack,
      resistances: { ...definition.power.resistances },
      initiative: definition.initiative, tags: [...definition.tags],
      violationLines: definition.violationLines,
    },
  ], rng, { id: 'lord', name: state.player.name });
  const sim = new BattleSim(world, rng, heritageBattleModifiers(state));
  sim.begin(battle);
  const urban: UrbanBattle = { id, npcId: null, monsterId: definition.id, contractId, companionId,
    cause: 'quest', locationId, witnesses: 0, battle,
    world: world.snapshot(), rng: rng.snapshot(), lastSpellAt: {}, result: null, consequencesApplied: false,
    log: [`${state.player.name} et ${selected.slave.name} descendent sur les lieux du contrat et affrontent ${definition.title}.`] };
  state.urbanBattle = urban;
  interruptForBattle(state);
  state.activeView = 'urban-combat';
  finishUrbanBattle(state, urban);
  return urban;
}

/** Raison pour laquelle la capture du monstre est refusée, ou `null`. */
export function captureBlockReason(state: GameState): string | null {
  const urban = state.urbanBattle;
  if (!urban?.contractId || !urban.monsterId) return 'Aucune capture n’est prévue ici.';
  if (urban.result === null) return 'Terminez le combat avant de capturer.';
  const enemy = urban.battle.actors.find((actor) => actor.id === enemyActorId(urban));
  const physicalCapture = urban.battle.outcome?.type === 'raider-down' && enemy?.hp === 0;
  const pactCapture = urban.battle.outcome?.type === 'raider-captured' &&
    urban.battle.outcome.raiderId === enemy?.id && !!enemy && enemy.hp > 0 && enemy.lust >= enemy.maxLust;
  if (urban.result !== 'victory' || !enemy || (!physicalCapture && !pactCapture)) {
    return 'Le monstre doit être vaincu à 0 PV ou soumis par le LUST.';
  }
  if (state.surface.guild.contracts[urban.contractId] !== 'active') return 'Ce contrat n’attend plus de capture.';
  return null;
}

/**
 * Confirmation métier de la capture : le contrat passe à « prêt » et la capture part en
 * transit vers Helliyard dans la même transaction, une seule fois. Fuite, défaite ou
 * mise à mort ne valident rien ; le contrat reste tentable selon les règles normales.
 */
export function confirmContractCapture(state: GameState): void {
  runInTransaction(state, () => {
    const reason = captureBlockReason(state);
    if (reason) throw new Error(reason);
    const urban = state.urbanBattle!;
    const contractId = urban.contractId!;
    const monsterId = urban.monsterId!;
    const title = monsters.find((monster) => monster.id === monsterId)?.title ?? monsterId;
    const guild = state.surface.guild;
    guild.contracts[contractId] = 'ready';
    guild.captures = { ...guild.captures, [contractId]: monsterId };
    const method = urban.battle.outcome?.type === 'raider-captured' ? 'pact' as const : 'capture' as const;
    const pact = method === 'pact' ? {
      id: `monster-binding:${contractId}:${monsterId}`, title: `Pacte de liaison · ${title}`,
      kind: 'binding' as const, patronId: 'hero' as const, targetId: monsterId,
      degree: 1 as const, status: 'active' as const, source: 'lust-defeat' as const, createdDay: state.day,
    } : undefined;
    state.surface.capturedMonster = { monsterId, contractId, method, ...(pact ? { pact } : {}) };
    urban.log.push(method === 'pact'
      ? `Pacte scellé avec ${title} : le monstre est lié au héros et le contrat est prêt.`
      : `Capture physique de ${title} après sa défaite : le contrat est prêt.`);
    pushCityLog(state.city, state.day, 'urban-capture', `${urban.locationId} · capture de ${title}.`, () => state.nextId());
  });
}

function finishUrbanBattle(state: GameState, urban: UrbanBattle): void {
  const ally = urban.companionId === null ? undefined : urban.battle.actors.find(actor => actor.id === urban.companionId);
  const slave = urban.companionId === null ? undefined : state.dungeon.slaves.get(urban.companionId);
  if (ally && slave) { slave.raidHp = ally.hp; slave.raidMaxHp = ally.maxHp; }
  if (urban.result === null && urban.battle.outcome) {
    urban.result = urban.battle.outcome.type === 'raider-down' || urban.battle.outcome.type === 'raider-captured'
      ? 'victory' : urban.battle.outcome.type === 'room-cleared' ? 'defeat' : 'stalemate';
  }
  if (urban.consequencesApplied) return;
  urban.detail = outcomeOf(urban);
  urban.phase = urban.result === null ? 'fighting' :
    urban.npcId && urban.result === 'victory' ? 'awaiting-resolution' : 'resolved';
  if (urban.result === null) return;
  urban.consequencesApplied = true;
  if (urban.npcId === 'marraine' && isTsunadeMarraineArcActive(state) && urban.result !== 'victory') {
    noteTsunadeMarraineBattleOutcome(state, urban.result);
  }
  const label = urban.result === 'victory' ? 'victoire' : urban.result === 'fled' ? 'fuite' : 'défaite';
  urban.log.push(`Combat terminé : ${label}.`);
  // Mission autorisée : un contrat de capture ne compte pas comme une agression civile.
  if (urban.monsterId === null && state.surface.position === 'city' && urban.witnesses > 0 && urban.cause !== 'duel') {
    state.searchHeat = Math.min(4, state.searchHeat + 1);
  }
  const enemyName = urban.monsterId !== null
    ? monsters.find((monster) => monster.id === urban.monsterId)?.title ?? urban.monsterId
    : urban.npcId;
  pushCityLog(state.city, state.day, 'urban-combat', `${urban.locationId} · ${urban.cause} contre ${enemyName} : ${label}.`, () => state.nextId());
  if (urban.result === 'defeat' && urban.companionId === null && !(urban.npcId === 'marraine' && isTsunadeMarraineArcActive(state))) {
    state.surface.position = HOME;
    state.surface.service = null;
    state.surface.travel = null;
    if (!state.surface.visited.includes(HOME)) state.surface.visited.push(HOME);
    state.activeTownLocationId = null;
    state.urbanBattle = null;
    state.activeView = 'main-menu';
  }
  if (urban.npcId === 'marraine') reconcileTsunadeMarrainePresence(state);
}

function urbanSpells(state: GameState) {
  return raidSpellbook(state).filter(spell =>
    spell.soulEffect !== 'summon' && spell.soulEffect !== 'linked' &&
    (!spell.tags.includes('soul') || state.player.soul.prepared.includes(spell.id)));
}

function urbanSpellBlockReason(state: GameState, urban: UrbanBattle, spell: SpellDef): string | undefined {
  if (urban.battle.playerActionUsed) return 'Action déjà utilisée.';
  const reason = spellPayment(state, spell, 'urban').quote.reason;
  if (reason) return reason;
  const clock = urban.world.tick;
  if (clock - (urban.lastSpellAt[spell.id] ?? -spell.cooldownTicks) < spell.cooldownTicks) return 'Sort en recharge.';
  const npc = urban.battle.actors.find(actor => actor.id === enemyActorId(urban) && actor.hp > 0);
  if (!npc) return 'Aucune cible vivante.';
  if (spellRequiresTargetMana(spell) && (npc.mana ?? 0) <= 0) return 'La cible n’a plus de mana à voler.';
  const ally = urban.battle.actors.find(actor => actor.id === (urban.companionId ?? URBAN_HERO_ACTOR_ID) && actor.hp > 0);
  if ((spell.effect === 'heal' || spell.effect === 'buff') && !ally) return 'Un allié vivant est nécessaire.';
  if (spell.effect === 'heal' && ally && ally.hp >= ally.maxHp) return 'L’allié est déjà en pleine santé.';
  if (spell.soulEffect === 'dispel' && !(npc.mana || npc.statuses.some(status => status.id === 'buff' && status.endsAt > urban.world.tick))) return 'Aucun effet ou mana à dissiper.';
}

export function urbanBattleAction(state: GameState, payload: Readonly<Record<string, unknown>>) {
  return runInTransaction(state, () => {
    const urban = state.urbanBattle;
    if (!urban || urban.result !== null || payload.battleId !== urban.id || payload.round !== urban.battle.round || payload.turnIndex !== urban.battle.turnIndex) throw new Error('Combat obsolète ou terminé.');
    if (urban.battle.activeActorId !== urban.battle.lord.id) throw new Error('Attendez le tour du héros.');
    const world = World.restore({ next: () => state.nextId() }, urban.world);
    const rng = SeededRandom.restore(urban.rng);
    const sim = new BattleSim(world, rng, heritageBattleModifiers(state));
    const before = world.events.length;
    const action = payload.action;
    const enemy = urban.battle.actors.find(actor => actor.id === enemyActorId(urban))!;
    const enemyBefore = { hp: enemy.hp, lust: enemy.lust };
    let combatResult: { target: string; damage: number; lustGained: number; manaStolen: number; resistance: number; resistanceAfter?: number; statuses: string[] } | undefined;
    if (action === 'simple-attack') {
      if (urban.battle.playerActionUsed) throw new Error('Action déjà utilisée.');
      // Attaque simple universelle : gratuite, puissance serveur (héritage
      // déjà inclus), aucune ressource débitée.
      const profile = simpleAttackProfile(state);
      sim.simpleStrike(urban.battle, profile.power, profile.style);
      combatResult = { target: enemy.name, damage: enemyBefore.hp - enemy.hp, lustGained: 0,
        manaStolen: 0, resistance: effectiveResistance(enemy, 'damage', world.tick), statuses: [] };
    } else if (action === 'lust-impulse') {
      if (urban.battle.playerActionUsed) throw new Error('Action déjà utilisée.');
      // Impulsion LUST universelle : gratuite, résolution canonique du moteur
      // LUST (Commandement), aucune hypnose ni capture native.
      const profile = lustImpulseProfile(state);
      sim.lustImpulse(urban.battle, profile.power);
      combatResult = { target: enemy.name, damage: 0, lustGained: enemy.lust - enemyBefore.lust,
        manaStolen: 0, resistance: effectiveResistance(enemy, 'lust', world.tick), statuses: [] };
    } else if (action === 'attack') {
      if (state.player.energy < SHADOW_STRIKE_ENERGY_COST) throw new Error('Énergie insuffisante.');
      const bonus = sinCombatDamagePercent(state, enemy, world.tick);
      sim.shadowStrike(urban.battle, shadowStrikeDamage(state) * (1 + bonus / 100));
      state.player.energy -= SHADOW_STRIKE_ENERGY_COST;
      combatResult = { target: enemy.name, damage: enemyBefore.hp - enemy.hp, lustGained: 0,
        manaStolen: 0, resistance: effectiveResistance(enemy, 'damage', world.tick), statuses: [] };
    } else if (action === 'correction') {
      const magnitude = sinCorrectionDamage(state);
      if (magnitude <= 0) throw new Error('Le talent Correction doit être appris et actif.');
      if (payload.targetId !== enemy.id || enemy.hp <= 0 || urban.battle.playerActionUsed) throw new Error('Action ou cible de Correction invalide.');
      const bonus = sinCombatDamagePercent(state, enemy, world.tick);
      sinPayment(state, 'correction').apply(() => sim.shadowStrike(urban.battle, magnitude * (1 + bonus / 100), { marked: sinCorrectionMarks(state) }));
      const damage = enemyBefore.hp - enemy.hp;
      if (damage > 0) grantTaint(state, 'wrath', SIN_TAINT_GAINS.correction, `correction:${urban.id}:${urban.battle.round}`);
      combatResult = { target: enemy.name, damage, lustGained: 0, manaStolen: 0, resistance: effectiveResistance(enemy, 'damage', world.tick),
        statuses: enemy.statuses.filter(status => status.id === 'wrath-correction' || status.id === 'wrath-mark').map(status => status.id) };
    } else if (action === 'break') {
      const axis = payload.resistance;
      if (axis !== 'damage' && axis !== 'lust' && axis !== 'control') throw new Error('Choisissez une résistance valide.');
      if (payload.targetId !== enemy.id || enemy.hp <= 0) throw new Error('Cible de Bris invalide.');
      if (enemy.resistances[axis] <= 0) throw new Error('La cible ne possède pas cette résistance.');
      const magnitude = sinBreakMagnitude(state);
      if (magnitude <= 0) throw new Error('Le talent Bris doit être appris et actif.');
      const resistance = effectiveResistance(enemy, axis, world.tick);
      sinPayment(state, 'break').apply(() => sim.breakResistance(urban.battle, axis, magnitude));
      combatResult = { target: enemy.name, damage: 0, lustGained: 0, manaStolen: 0, resistance,
        resistanceAfter: effectiveResistance(enemy, axis, world.tick), statuses: [`wrath-break-${axis}`] };
    } else if (action === 'spell') {
      const spell = urbanSpells(state).find(item => item.id === payload.spellId);
      if (!spell) throw new Error('Sort urbain indisponible.');
      const blocked = urbanSpellBlockReason(state, urban, spell);
      if (blocked) throw new Error(blocked);
      const targetId = spell.effect === 'heal' || spell.effect === 'buff' ? (urban.companionId ?? URBAN_HERO_ACTOR_ID) : enemy.id;
      if (payload.targetId !== undefined && payload.targetId !== targetId) throw new Error('Cible de sort invalide.');
      const statusBefore = new Set(enemy.statuses.map(status => status.id));
      const resistance = effectiveResistance(enemy, spell.effect === 'damage' || spell.effect === 'lust' ? spell.effect : 'control', world.tick);
      const payment = spellPayment(state, spell, 'urban');
      usePower(state, payment.action, payment.costs, () => sim.castSpell(urban.battle, spell, {
        magnitudeBonusPercent: combatSpellBonusPercent(state, spell, enemy, world.tick),
        summonAttackBonusPercent: heritagePercentBonus(state, 'spectral-summon-damage'),
      }));
      let manaStolen = 0;
      if (spell.manaSteal) {
        manaStolen = Math.min(resistanceAdjusted(spell.manaSteal, effectiveResistance(enemy, 'lust', world.tick)), enemy.mana ?? 0, PLAYER_MANA_CAP - state.player.mana);
        enemy.mana = (enemy.mana ?? 0) - manaStolen;
        state.player.mana += manaStolen;
      }
      urban.lastSpellAt[spell.id] = world.tick;
      if (spell.effect === 'damage' || spell.effect === 'lust' || spell.effect === 'control' || spell.effect === 'debuff') {
        combatResult = { target: enemy.name, damage: enemyBefore.hp - enemy.hp, lustGained: enemy.lust - enemyBefore.lust,
          manaStolen, resistance,
          statuses: enemy.statuses.filter(status => !statusBefore.has(status.id)).map(status => status.id) };
      }
    } else if (action === 'item') {
      if (urban.battle.playerActionUsed) throw new Error('Action déjà utilisée.');
      useConsumableCommand(state, { itemId: MANA_PHIAL_ID });
      urban.battle.playerActionUsed = true;
    } else if (action === 'command') {
      if (urban.battle.playerActionUsed) throw new Error('Action déjà utilisée.');
      if (urban.companionId === null) throw new Error('Aucun esclave n’accompagne le héros.');
      sim.command(urban.battle, urban.companionId, enemyActorId(urban));
      urban.battle.playerActionUsed = true;
    } else if (action === 'flee') {
      if (urban.battle.playerActionUsed) throw new Error('Action déjà utilisée.');
      urban.result = 'fled';
    } else if (action === 'end-turn') {
      sim.endTurn(urban.battle);
    } else throw new Error('Action urbaine inconnue.');
    urban.log.push(...world.events.slice(before).map(event => event.type.replaceAll('_', ' ').toLowerCase()));
    urban.log = urban.log.slice(-24);
    urban.world = world.snapshot();
    urban.rng = rng.snapshot();
    if (!urban.battle.outcome && urban.battle.round > MAX_BATTLE_ROUNDS) urban.result = 'stalemate';
    finishUrbanBattle(state, urban);
    return combatResult;
  });
}

export function leaveUrbanBattle(state: GameState): void {
  const urban = state.urbanBattle;
  if (urban?.phase === 'awaiting-resolution') throw new Error('Choisissez le sort du personnage.');
  if (!urban?.result) throw new Error('Terminez le combat avant de partir.');
  state.urbanBattle = null;
  reconcileTsunadeMarrainePresence(state);
  openCurrentPlace(state);
  resumeTsunadeDialogueAfterBattle(state);
  // « Retour au lieu » : un combat de capture commencé dans un lieu de la ville
  // (la taverne du contrat) ramène à ce lieu, pas à l'accueil général du quartier.
  if (urban.monsterId !== null && state.surface.position === CITY) {
    state.surface.service = urban.locationId;
    state.activeTownLocationId = urban.locationId;
    state.activeView = 'town-location';
  }
}

export function normalizeUrbanBattle(raw: unknown, state: GameState): UrbanBattle | null {
  if (raw === null || raw === undefined) return null;
  if (typeof raw !== 'object' || Array.isArray(raw)) throw new TypeError('Combat urbain invalide.');
  const battle = raw as Partial<UrbanBattle>;
  // Combat de contrat (monstre du catalogue) ou combat urbain ordinaire (PNJ) :
  // les vieilles sauvegardes, sans monsterId/contractId, restent des combats de PNJ.
  const monsterBattle = battle.monsterId != null;
  const enemyId = monsterBattle ? `monster-${battle.monsterId}` : `npc-${battle.npcId}`;
  const contract = typeof battle.contractId === 'string'
    ? GUILD_CONTRACTS.find((entry) => entry.id === battle.contractId) : undefined;
  const enemyValid = monsterBattle
    ? monsters.some((monster) => monster.id === battle.monsterId) && contract?.captureMonsterId === battle.monsterId
    : typeof battle.npcId === 'string' && npcDefinitionById(battle.npcId) !== undefined && battle.contractId == null;
  const soloBattle = !monsterBattle && battle.companionId === null;
  const defenderId = soloBattle ? URBAN_HERO_ACTOR_ID : battle.companionId;
  const defenderValid = soloBattle || (typeof battle.companionId === 'string' && state.dungeon.slaves.has(battle.companionId));
  if (typeof battle.id !== 'string' || !defenderValid || !enemyValid ||
    !battle.battle || !Array.isArray(battle.battle.actors) || !Array.isArray(battle.battle.turnOrder) ||
    !battle.world || !Array.isArray(battle.world.events) || !Array.isArray(battle.rng) ||
    !Array.isArray(battle.log) || battle.log.some(line => typeof line !== 'string') ||
    typeof battle.consequencesApplied !== 'boolean' || !battle.lastSpellAt || typeof battle.lastSpellAt !== 'object' ||
    typeof battle.locationId !== 'string' || typeof battle.witnesses !== 'number' || !Number.isSafeInteger(battle.witnesses) || battle.witnesses < 0 ||
    !['attack', 'hostile-dialogue', 'suspicion', 'theft', 'infiltration', 'quest', 'duel'].includes(battle.cause ?? '') ||
    ![null, 'victory', 'defeat', 'fled', 'stalemate'].includes(battle.result ?? null) ||
    (battle.result === null) === battle.consequencesApplied ||
    !Number.isSafeInteger(battle.battle.round) || battle.battle.round < 1 ||
    !Number.isSafeInteger(battle.battle.turnIndex) || battle.battle.turnIndex < 0 ||
    battle.battle.turnIndex >= battle.battle.turnOrder.length ||
    !battle.battle.actors.some(actor => actor.id === defenderId && actor.side === 'dungeon') ||
    !battle.battle.actors.some(actor => actor.id === enemyId && actor.side === 'invader') ||
    (!soloBattle && !battle.battle.turnOrder.includes(battle.companionId as string)) ||
    (soloBattle && battle.battle.turnOrder.includes(URBAN_HERO_ACTOR_ID)) || !battle.battle.turnOrder.includes(enemyId) ||
    !battle.battle.turnOrder.includes(battle.battle.lord?.id ?? '') ||
    battle.battle.actors.some(actor => !Number.isFinite(actor.hp) || !Number.isFinite(actor.maxHp) || actor.hp < 0 || actor.hp > actor.maxHp || actor.maxHp <= 0)) throw new TypeError('Combat urbain invalide.');
  SeededRandom.restore(battle.rng);
  World.restore({ next: () => state.nextId() }, battle.world);
  battle.npcId = monsterBattle ? null : battle.npcId!;
  battle.monsterId = monsterBattle ? battle.monsterId! : null;
  battle.contractId = battle.contractId ?? null;
  if (!monsterBattle) battle.battle.urbanNpc = true;
  const restored = battle as UrbanBattle;
  const detail = outcomeOf(restored);
  if (battle.phase === undefined && battle.detail === undefined) {
    restored.phase = battle.result === null ? 'fighting' : 'resolved';
    restored.detail = detail;
    if (battle.result === 'victory' && battle.npcId) restored.legacyVictory = true;
  } else {
    const event = state.urbanRegistry?.resolutions.find(e => e.battleId === battle.id);
    const pending = battle.npcId && battle.result === 'victory' && !event && !battle.legacyVictory;
    const phase = battle.result === null ? 'fighting' : pending ? 'awaiting-resolution' : 'resolved';
    if ((battle.legacyVictory !== undefined && (battle.legacyVictory !== true || event || !battle.npcId || battle.result !== 'victory')) ||
        battle.phase !== phase || battle.detail !== detail || (battle.result === 'victory' && battle.phase !== 'resolved' && (!detail || battle.battle.outcome?.raiderId !== enemyId)) ||
        battle.receiptId !== event?.receiptId || (event && (event.personId !== 'npc-' + battle.npcId ||
          (detail === 'hp-victory') !== ['capture', 'execute'].includes(event.choice)))) {
      throw new TypeError('Résolution urbaine invalide.');
    }
  }
  restored.pact = normalizePactFlow(battle.pact, restored, state);
  return restored;
}

export function urbanBattleDto(state: GameState) {
  const urban = state.urbanBattle;
  if (!urban) return null;
  const active = urban.result === null && urban.battle.activeActorId === urban.battle.lord.id && !urban.battle.playerActionUsed;
  const ally = urban.battle.actors.find(item => item.id === (urban.companionId ?? URBAN_HERO_ACTOR_ID))!;
  const enemy = urban.battle.actors.find(item => item.id === enemyActorId(urban))!;
  const companion = urban.companionId ? state.dungeon.slaves.get(urban.companionId) : undefined;
  const equipment = (companion?.equipment ?? []).flatMap(id => {
    const item = itemFor(id);
    return item ? [{ id, title: item.title }] : [];
  });
  const availableSpells = urbanSpells(state);
  const payload = { battleId: urban.id, round: urban.battle.round, turnIndex: urban.battle.turnIndex };
  const correctionDamage = sinCorrectionDamage(state);
  const breakMagnitude = sinBreakMagnitude(state);
  const correction = sinPayment(state, 'correction');
  const breaking = sinPayment(state, 'break');
  const correctionReason = !active ? 'Attendez votre tour.' : correction.reason;
  return { id: urban.id, npcId: urban.npcId, monsterId: urban.monsterId, contractId: urban.contractId, companionId: urban.companionId, locationId: urban.locationId,
    unavailablePowers: raidSpellbook(state).filter(s => state.player.soul.prepared.includes(s.id) &&
      (s.soulEffect === 'summon' || s.soulEffect === 'linked')).map(s => ({
      title: s.title, reason: s.soulEffect === 'summon' ? 'Aucune place pour une invocation en ville.' : 'Le pacte exige deux défenseurs.',
    })),
    phase: urban.phase, detail: urban.detail,
    pact: urban.pact ? {
      step: urban.pact.step, revision: urban.pact.revision, primary: urban.pact.primary, specialty: urban.pact.specialty,
      sceneId: urban.pact.sceneId, sceneKind: urban.pact.sceneKind, consent: urban.pact.consent,
    } : null,
    resolution: state.urbanRegistry?.resolutions.find(e => e.battleId === urban.id),
    witnesses: urban.witnesses, tick: urban.world.tick,
    battle: { ...urban.battle, actors: urban.battle.actors.map(actor => ({
      ...actor,
      ...(actor.id === urban.companionId ? { equipment } : {}),
      statuses: actor.statuses.filter(status => status.endsAt > urban.world.tick),
      resistances: { damage: effectiveResistance(actor, 'damage', urban.world.tick), lust: effectiveResistance(actor, 'lust', urban.world.tick), control: effectiveControlResistance(actor, urban.world.tick) },
    })) }, result: urban.result, log: urban.log,
    hero: { name: state.player.name, energy: state.player.energy, mana: state.player.mana,
      portrait: state.player.customPortraitUrl ?? heroClassArtwork(state.player.originId ?? 'dimensional-architect'),
      equipment: activeHeroEquipment(state).map(item => ({ id: item.id, title: item.title })),
      ...(urban.companionId === null ? { hp: ally.hp, maxHp: ally.maxHp } : {}) },
    actions: urban.phase === 'awaiting-resolution' ? resolutionPhaseActions(state, urban) : urban.result ? [
      ...(captureBlockReason(state) === null ? [{
        id: 'urban-capture', label: urban.battle.outcome?.type === 'raider-captured'
          ? `Sceller un pacte · ${enemy.name}` : `Capturer · ${enemy.name} vaincu`, enabled: true, payload: { battleId: urban.id },
      }] : []),
      { id: 'urban-leave', label: 'Retour au lieu', enabled: true },
    ] : [
      ...(() => {
        const simpleProfile = simpleAttackProfile(state);
        const simpleStyleLabel = simpleProfile.style === 'physical' ? 'physique' : 'magique';
        const simpleHeritage = simpleProfile.heritagePercent !== 0
          ? ` · héritage ${simpleProfile.heritagePercent > 0 ? '+' : ''}${simpleProfile.heritagePercent} %`
          : '';
        const lustProfile = lustImpulseProfile(state);
        const lustFull = enemy.lust >= enemy.maxLust;
        return [
          { id: 'urban-action', label: `Attaque simple · ${simpleProfile.power} PV de base · ${simpleStyleLabel} (${simpleProfile.statLabel})${simpleHeritage} · ${enemy.name} · 0 ressource`,
            enabled: active, payload: { ...payload, action: 'simple-attack' } },
          { id: 'urban-action', label: `Impulsion LUST · ${lustProfile.power} Luxure · ${lustProfile.statLabel} · ${enemy.name} · 0 ressource`,
            enabled: active && !lustFull, ...(lustFull ? { disabledReason: 'La cible a atteint sa limite de luxure.' } : {}),
            payload: { ...payload, action: 'lust-impulse' } },
        ];
      })(),
      { id: 'urban-action', label: `Attaquer · ${Math.floor(shadowStrikeDamage(state) * (1 + sinCombatDamagePercent(state, enemy, urban.world.tick) / 100))} PV de base · ${enemy.name} · 1 énergie`,
        enabled: active && state.player.energy >= SHADOW_STRIKE_ENERGY_COST, payload: { ...payload, action: 'attack' } },
      ...(correctionDamage > 0 ? [{
        id: 'urban-action',
        label: `Correction · ${Math.floor(correctionDamage * (1 + sinCombatDamagePercent(state, enemy, urban.world.tick) / 100))} PV · −8 pp CTRL${sinCorrectionMarks(state) ? ' · marque' : ''} · 2 tours · ${correction.label}`,
        enabled: correctionReason === undefined, ...(correctionReason ? { disabledReason: correctionReason } : {}),
        payload: { ...payload, action: 'correction', targetId: enemy.id },
      }] : []),
      ...(breakMagnitude > 0 ? (['damage', 'lust', 'control'] as const).map(axis => {
        const reason = !active ? 'Attendez votre tour.' : breaking.reason ? breaking.reason : enemy.resistances[axis] <= 0 ? 'La cible ne possède pas cette résistance.' : undefined;
        const label = { damage: 'PV', lust: 'Luxure', control: 'CTRL' }[axis];
        return { id: 'urban-action', label: `Bris · ${label} −${breakMagnitude} pp · 2 tours · ${breaking.label}`,
          enabled: reason === undefined, ...(reason ? { disabledReason: reason } : {}),
          payload: { ...payload, action: 'break', targetId: enemy.id, resistance: axis } };
      }) : []),
      ...availableSpells.map(spell => {
        const reason = active ? urbanSpellBlockReason(state, urban, spell) : 'Attendez votre tour.';
        return { id: 'urban-action', label:
          `${spell.tags.includes('soul') ? 'Héritage' : spell.effect === 'lust' ? 'LUST' : 'Magie'} · ${spell.title} · ${spellPayment(state, spell, 'urban').label}`,
          enabled: reason === undefined, ...(reason ? { disabledReason: reason } : {}),
          payload: { ...payload, action: 'spell', spellId: spell.id, effect: spell.effect,
            ...combatSpellPreview(state, spell, enemy, urban.world.tick),
            durationTicks: spell.durationTicks, cooldownTicks: spell.cooldownTicks,
            target: spell.effect === 'heal' || spell.effect === 'buff' ? ally.name : enemy.name,
            targetId: spell.effect === 'heal' || spell.effect === 'buff' ? ally.id : enemy.id,
            ...(spell.manaSteal === undefined ? {} : { manaSteal: spell.manaSteal }) } };
      }),
      ...((state.itemStock[MANA_PHIAL_ID] ?? 0) > 0 ? [{ id: 'urban-action', label: 'Objet · Fiole de mana', enabled: active && state.player.mana < PLAYER_MANA_CAP, payload: { ...payload, action: 'item' } }] : []),
      ...(urban.companionId === null ? [] : [{ id: 'urban-action', label: 'Commander l’esclave', enabled: active, payload: { ...payload, action: 'command' } }]),
      { id: 'urban-action', label: 'Fuir', enabled: active, payload: { ...payload, action: 'flee' } },
      { id: 'urban-action', label: 'Terminer le tour', enabled: urban.result === null && urban.battle.activeActorId === urban.battle.lord.id, payload: { ...payload, action: 'end-turn' } },
    ] };
}
