import type { NpcBondDto, NpcBondChain } from '../../../../../packages/lust/src/index.js';
import { clampIndicator } from '../../../../../packages/domain/src/city.js';
import { grantCorruptionTaint } from '../sins/corruption.js';
import {
  CORRUPTION_TAINT,
  GUARD_IDS,
  GUILD_RECEPTIONIST_ID,
  NPC_PERK_TUNING,
  TAVERN_KEEPER_IDS,
  npcDefinitionById,
  type NpcMood,
  type NpcServiceId,
} from '../../../../../packages/content/src/index.js';
import { cityChannelRandom } from '../../../../../packages/sim/src/index.js';
import { applyChaosDelta, applyCityEffects } from '../city/lifecycle.js';
import { consumeDayMinutes, ensureCityState, pushCityLog } from '../city/state.js';
import { MONSTER_COSTS } from '../state/definitions.js';
import type { GameState } from '../state/types.js';
import { addPlayerExperience } from '../systems/hero.js';
import { addMaterials } from '../systems/materials.js';
import { buildNpcChain, commitNpcChain } from './chain.js';

/**
 * Avantages des PNJ conquis (taverne, garde, guilde). Un PNJ passe en `love` dès que
 * son lien atteint « amoureuse » et en `broken` quand il est brisé (break yandere ou
 * psyché brisée). Les paliers ne sont jamais déduits ailleurs : tout passe par `npcMood`.
 */

type MoodInput = Pick<NpcBondDto, 'stage' | 'brokenAtDay' | 'psycheBroken' | 'dead'>;

export function npcMoodOf(npc: MoodInput): NpcMood {
  if (npc.dead) return 'normal';
  if (npc.brokenAtDay !== null || npc.psycheBroken) return 'broken';
  return npc.stage === 'in_love' || npc.stage === 'yandere' ? 'love' : 'normal';
}

/** Le portrait de profil bascule en version « broken » dès que la PNJ est brisée. */
export function npcPortraitMood(npc: MoodInput): 'calm' | 'broken' {
  return npcMoodOf(npc) === 'broken' ? 'broken' : 'calm';
}

export function npcMood(state: GameState, npcId: string): NpcMood {
  return npcMoodOf(buildNpcChain(state).dto(npcId));
}

export const marriageFlag = (npcId: string) => `NPC_${npcId.toUpperCase()}_SEEKS_MARRIAGE`;

export function seeksMarriage(state: GameState, npcId: string): boolean {
  return state.storyFlags[marriageFlag(npcId)] === true;
}

// --- Garde et chevaliers : la rue ne vous agresse plus -------------------------------------

/** Un gardien (garde ou chevalier) conquis laisse tranquille le héros dans la rue. */
export function guardsFriendly(state: GameState): boolean {
  const chain = buildNpcChain(state);
  return GUARD_IDS.some((npcId) => npcMoodOf(chain.dto(npcId)) !== 'normal');
}

// --- Guilde : ristourne sur la création de monstres ----------------------------------------

export function monsterDiscountPercent(state: GameState): number {
  return NPC_PERK_TUNING.guild.monsterDiscountPercent[npcMood(state, GUILD_RECEPTIONIST_ID)];
}

/** Prix payé pour invoquer un monstre, ristourne de la réceptionniste incluse (arrondi supérieur). */
export function monsterCreationCost(state: GameState, monsterId: string): bigint {
  const base = MONSTER_COSTS[monsterId]!;
  const discount = BigInt(monsterDiscountPercent(state));
  return (base * (100n - discount) + 99n) / 100n;
}

// --- Services conquis ----------------------------------------------------------------------

const PERK_SERVICES: ReadonlySet<NpcServiceId> = new Set<NpcServiceId>([
  'sleep-over',
  'guard-training',
  'alter-reports',
  'influence-surroundings',
  'private-office',
]);

export function isPerkService(service: NpcServiceId): boolean {
  return PERK_SERVICES.has(service);
}

const perkFlagPrefix = (npcId: string, service: NpcServiceId) =>
  `PERK_${npcId.toUpperCase()}_${service.toUpperCase().replaceAll('-', '_')}_D`;

function usedToday(state: GameState, npcId: string, service: NpcServiceId): boolean {
  return state.storyFlags[`${perkFlagPrefix(npcId, service)}${state.day}`] === true;
}

function markUsed(state: GameState, npcId: string, service: NpcServiceId): void {
  const prefix = perkFlagPrefix(npcId, service);
  for (const key of Object.keys(state.storyFlags)) {
    if (key.startsWith(prefix)) delete state.storyFlags[key];
  }
  state.storyFlags[`${prefix}${state.day}`] = true;
}

export function sleepQuote(mood: NpcMood): { price: bigint; discountPercent: number } {
  const tuning = NPC_PERK_TUNING.sleep;
  const discountPercent = tuning.discountPercent[mood];
  return { price: (tuning.basePriceGold * BigInt(100 - discountPercent) + 99n) / 100n, discountPercent };
}

function roleAllows(npcId: string, service: NpcServiceId): boolean {
  switch (service) {
    case 'sleep-over': return TAVERN_KEEPER_IDS.includes(npcId);
    case 'guard-training':
    case 'alter-reports':
    case 'influence-surroundings': return GUARD_IDS.includes(npcId);
    case 'private-office': return npcId === GUILD_RECEPTIONIST_ID;
    default: return false;
  }
}

export interface PerkServiceStatus {
  /** Faux : le service est une récompense qui n'existe pas encore, on ne l'affiche pas. */
  readonly visible: boolean;
  readonly reason: string;
  readonly minutes: number;
  readonly label: string;
}

export function perkServiceMinutes(service: NpcServiceId): number {
  const tuning = NPC_PERK_TUNING;
  switch (service) {
    case 'sleep-over': return tuning.sleep.minutes;
    case 'guard-training': return tuning.guards.trainingMinutes;
    case 'alter-reports': return tuning.guards.reportsMinutes;
    case 'influence-surroundings': return tuning.guards.influenceMinutes;
    case 'private-office': return tuning.guild.officeMinutes;
    default: return 30;
  }
}

export function perkServiceStatus(state: GameState, npcId: string, service: NpcServiceId): PerkServiceStatus {
  const minutes = perkServiceMinutes(service);
  if (!roleAllows(npcId, service)) return { visible: false, reason: 'Service indisponible.', minutes, label: '' };
  const mood = npcMood(state, npcId);
  if (service === 'sleep-over') {
    const { price, discountPercent } = sleepQuote(mood);
    const label = discountPercent > 0
      ? `Dormir sur place · ${price} or (−${discountPercent} %)`
      : `Dormir sur place · ${price} or`;
    const reason = state.dungeon.gold < price
      ? `Une chambre coûte ${price} or.`
      : state.player.soul.coherence >= 100 ? 'Votre cohérence est déjà pleine.' : '';
    return { visible: true, reason, minutes, label };
  }
  if (mood === 'normal') return { visible: false, reason: 'Elle ne vous doit encore rien.', minutes, label: '' };
  const labels: Partial<Record<NpcServiceId, string>> = {
    'guard-training': 'Entraînement avec la garde',
    'alter-reports': 'Modifier les rapports',
    'influence-surroundings': 'Influencer les alentours',
    'private-office': 'Entrer dans le bureau privé',
  };
  return {
    visible: true,
    reason: usedToday(state, npcId, service) ? 'Déjà fait aujourd’hui.' : '',
    minutes,
    label: labels[service] ?? service,
  };
}

/** Exécute un service conquis ; l'appelant l'enveloppe dans une transaction. */
export function runPerkService(state: GameState, npcId: string, service: NpcServiceId): string {
  const status = perkServiceStatus(state, npcId, service);
  if (!status.visible) throw new Error(status.reason);
  if (status.reason) throw new Error(status.reason);
  const city = ensureCityState(state);
  const mood = npcMood(state, npcId);
  const name = npcDefinitionById(npcId)?.name ?? npcId;
  const tuning = NPC_PERK_TUNING;
  consumeDayMinutes(state, status.minutes);
  let line: string;

  if (service === 'sleep-over') {
    const { price, discountPercent } = sleepQuote(mood);
    if (price > 0n) state.services.ledger.apply(state.dungeon, -price, `tavern:sleep:${npcId}:${state.day}:${state.clockTick()}`);
    state.player.soul.coherence = Math.min(100, state.player.soul.coherence + tuning.sleep.coherence);
    line = discountPercent > 0
      ? `${name} vous fait une ristourne : la chambre ne coûte que ${price} or.`
      : `Vous prenez une chambre à l’étage pour ${price} or.`;
    const roll = cityChannelRandom(city, 'npc-perk', state.day);
    city.rngCounter += 1;
    if (roll() * 100 < tuning.sleep.slipInChance[mood]) {
      state.player.soul.coherence = Math.min(100, state.player.soul.coherence + tuning.sleep.slipInCoherence);
      const chain = buildNpcChain(state);
      const bond = chain.state(npcId);
      bond.attachment = clampIndicator(bond.attachment + tuning.sleep.slipInAttachment);
      commitNpcChain(state, chain);
      line += ` Au cœur de la nuit, ${name} se glisse dans la chambre ; vous vous réveillez pleinement reposé.`;
      grantCorruptionTaint(state, CORRUPTION_TAINT.slipIn.sinId, CORRUPTION_TAINT.slipIn.amount, `slip-in:${npcId}:${state.day}`, `nuit avec ${name}`);
    }
  } else if (service === 'guard-training') {
    const key = mood === 'broken' ? 'broken' : 'love';
    const xp = tuning.guards.trainingBaseXp[key] + tuning.guards.trainingXpPerLevel[key] * state.player.level;
    addPlayerExperience(state, xp, { id: `guard-training:${npcId}:${state.day}`, sourceType: 'entraînement' });
    line = `${name} vous entraîne à la caserne : +${xp} expérience.`;
  } else if (service === 'alter-reports') {
    state.searchHeat = Math.max(0, state.searchHeat - tuning.guards.reportsHeatCut);
    applyCityEffects(state, city, [{ type: 'infamy', delta: -tuning.guards.reportsInfamyCut }], `perk:${npcId}`);
    line = `${name} réécrit les rapports de ronde : les recherches vous perdent de vue et votre infamie retombe.`;
  } else if (service === 'influence-surroundings') {
    city.defense = clampIndicator(city.defense - tuning.guards.influenceDefenseCut);
    applyChaosDelta(state, city, tuning.guards.influenceChaosBp);
    grantCorruptionTaint(state, CORRUPTION_TAINT.influenceSurroundings.sinId, CORRUPTION_TAINT.influenceSurroundings.amount, `influence:${npcId}:${state.day}`, `influence sur la garde de ${name}`);
    line = `${name} déplace les patrouilles et fait taire les avant-postes : les alentours de la ville s’ouvrent à votre influence.`;
  } else {
    const amount = tuning.guild.officeMaterials[mood === 'broken' ? 'broken' : 'love'];
    addMaterials(state, amount);
    line = `${name} vous laisse entrer dans le bureau privé : vous repartez avec ${amount} lots de restes de monstres.`;
  }

  if (service !== 'sleep-over') markUsed(state, npcId, service);
  pushCityLog(city, state.day, 'npc-service', line, state.nextId);
  state.dungeon.version += 1;
  return line;
}

// --- Résolution journalière ----------------------------------------------------------------

/**
 * - Aubergiste brisée : elle veut désormais épouser le héros plutôt que de rester avec son
 *   ancien lien (drapeau + log une seule fois), et s'attache un peu plus chaque jour.
 * - Réceptionniste brisée : elle introduit des monstres en ville et fait du commerce parallèle.
 */
export function resolveNpcPerksDay(state: GameState, chain: NpcBondChain): void {
  const city = ensureCityState(state);
  const dead = new Set(chain.snapshot().deadIds);
  for (const npcId of TAVERN_KEEPER_IDS) {
    const dto = chain.dto(npcId);
    if (npcMoodOf(dto) !== 'broken') continue;
    const bond = chain.state(npcId);
    bond.attachment = clampIndicator(bond.attachment + NPC_PERK_TUNING.sleep.marriageAttachmentPerDay);
    const flag = marriageFlag(npcId);
    if (state.storyFlags[flag] === true) continue;
    state.storyFlags[flag] = true;
    if (bond.allegiance === 'holder') bond.allegiance = 'contested';
    const name = npcDefinitionById(npcId)?.name ?? npcId;
    const holder = bond.holderId === null ? null : npcDefinitionById(bond.holderId)?.name ?? null;
    // Depuis le break « kill », c'est le partenaire qui meurt, pas la PNJ.
    const holderGone = bond.holderId !== null &&
      (dead.has(bond.holderId) || (bond.holderKilledAtDay ?? null) !== null);
    pushCityLog(
      city,
      state.day,
      'npc-service',
      holder === null
        ? `${name} ne parle plus que de vous : elle veut vous épouser.`
        : holderGone
          ? `${name} est libre depuis la mort de ${holder} : elle veut vous épouser.`
          : `${name} veut désormais vous épouser plutôt que de rester avec ${holder}.`,
      state.nextId,
    );
  }

  if (npcMoodOf(chain.dto(GUILD_RECEPTIONIST_ID)) === 'broken') {
    const tuning = NPC_PERK_TUNING.guild;
    applyChaosDelta(state, city, tuning.smugglingChaosBp);
    state.services.ledger.apply(state.dungeon, tuning.smugglingGold, `guild:smuggling:${state.day}`);
    pushCityLog(
      city,
      state.day,
      'npc-service',
      `La réceptionniste de la guilde introduit des monstres en ville et fait du commerce parallèle : +${tuning.smugglingGold} or, chaos +${(tuning.smugglingChaosBp / 100).toFixed(2)} %.`,
      state.nextId,
    );
  }
}
