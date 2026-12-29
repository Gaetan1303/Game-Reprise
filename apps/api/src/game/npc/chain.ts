import { pactSocialBonus } from '../soul/catalog.js';
import { quotePower, usePower, type PowerCost } from '../soul/resources.js';
import {
  NpcBondChain,
  normalizeNpcChainSnapshot,
  type NpcBondDto,
  type NpcChainSnapshot,
} from '../../../../../packages/lust/src/index.js';
import { allNpcDefinitions, type NpcDefinition, type NpcServiceId } from '../../../../../packages/content/src/index.js';
import { NPC_LOCATIONS } from '../../../../../packages/content/src/worldMap.js';
import { effectiveSocialPresence, sinOralLustBonusPercent, sinSpendCoherence, sinTalentActiveRank } from '../sins/engine.js';
import type { GameState } from '../state/types.js';
import { NTR_TUNING, type InfiltrationAction } from '../../../../../packages/lust/src/bond.js';
import { heritageHypnosisTuning } from '../soul/heritages.js';

export const SEDUCE_COHERENCE_COST = 2;
export const SEDUCE_TETE_A_TETE_EXTRA = 1;
export const GIFT_GOLD_COST = 10n;
export const HYPNOTIZE_COHERENCE_COST = 3;
export const INFILTRATE_COHERENCE_COST = 2;
export const BREAK_COHERENCE_COST = 4;

const coherenceCosts = new Map([
  ['seduce', SEDUCE_COHERENCE_COST],
  ['gift', SEDUCE_COHERENCE_COST],
  ['private-meeting', SEDUCE_COHERENCE_COST + SEDUCE_TETE_A_TETE_EXTRA],
  ['hypnotize', HYPNOTIZE_COHERENCE_COST],
  ['infiltrate', INFILTRATE_COHERENCE_COST],
  ['geass', NTR_TUNING.geass.coherenceCost],
  ['break', BREAK_COHERENCE_COST],
  ['purify', NTR_TUNING.geass.purifyCoherenceCost],
]);

function npcCosts(state: GameState, action: string, gift = false) {
  const discount = action === 'geass' || action === 'purify' ? 0 : pactSocialBonus(state, 'discount');
  const amount = Math.max(1, coherenceCosts.get(action)! - discount);
  // Les modificateurs peuvent ajouter une composante même si son coût de base est nul.
  const costs: PowerCost[] = [{ resource: 'coherence', amount }, { resource: 'resonance', amount: 0 },
    { resource: 'mana', amount: action === 'geass' ? NTR_TUNING.geass.manaCost : 0 }];
  if (gift || action === 'gift') costs.push({ resource: 'gold', amount: GIFT_GOLD_COST });
  return costs;
}

export function npcActionQuote(state: GameState, action: string, gift = false) {
  if (!coherenceCosts.has(action)) return;
  const quote = quotePower(state, 'npc-' + action, npcCosts(state, action, gift));
  const label = [`${quote.coherence} COH`, quote.gold !== '0' && `${quote.gold} or`,
    quote.resonance && `${quote.resonance} Résonance`, quote.mana && `${quote.mana} mana`].filter(Boolean).join(' + ');
  return { ...quote, label };
}

export function useNpcAction<T>(state: GameState, action: string, effect: () => T, gift = false) {
  if (!coherenceCosts.has(action)) throw new Error('Action PNJ inconnue.');
  return usePower(state, 'npc-' + action, npcCosts(state, action, gift), effect);
}

export function availableInfiltrationActions(state: GameState, discretion: number): InfiltrationAction[] {
  const tuning = NTR_TUNING.infiltration;
  const rank = sinTalentActiveRank(state, 'envy.mirror.infiltration');
  const discount = tuning.envyDiscountPerRank[Math.min(rank, tuning.envyDiscountPerRank.length - 1)] ?? 0;
  return (Object.keys(tuning.discretionCost) as InfiltrationAction[]).filter(action =>
    Math.max(1, Math.ceil(tuning.discretionCost[action] * (100 - discount) / 100)) <= discretion);
}

/** Réglage joueur : coupe la chaîne NTR, remplace par le recrutement par dette. */
export const NTR_DISABLED_FLAG = 'ntr-disabled';

/** Journal conservé en sauvegarde : seuls les événements récents survivent. */
const JOURNAL_KEEP = 40;

export function ensureNpcSnapshot(state: GameState): NpcChainSnapshot {
  return state.npcs ?? normalizeNpcChainSnapshot(null, state.day);
}

function holderPresent(state: GameState, definition: NpcDefinition): boolean {
  if (!definition.holderPresent || definition.holderId === null) return definition.holderPresent;
  if (state.npcs?.deadIds.includes(definition.holderId)) return false;
  const holderLocation = state.surface.knownNpcs[definition.holderId] ?? NPC_LOCATIONS[definition.holderId];
  const npcLocation = state.surface.knownNpcs[definition.id] ?? definition.locationId ?? NPC_LOCATIONS[definition.id];
  return holderLocation !== undefined && holderLocation === npcLocation;
}

/**
 * Reconstruit la chaîne pour un appel : entités du catalogue, instantané
 * persistant, stats de You (diplomatie = CHA, magie = MENT) et réglages
 * déduits des talents d'Envie appris et actifs.
 */
export function buildNpcChain(state: GameState, payment?: 'geass' | 'purify'): NpcBondChain {
  // La chaîne est la source de vérité du débit : le geass et la purification
  // passent par ces callbacks, qui jettent avant toute mutation.
  const chain = new NpcBondChain({
    day: state.day,
    hero: {
      cha: effectiveSocialPresence(state),
      ment: state.player.stats.magic,
      // Hypnose PNJ : l'avantage de base reste lié à l'héritage d'origine
      // (Marionnettiste 55 %, autres 35 %, plafond 85 %), pas aux pouvoirs.
      hypnosisTuning: heritageHypnosisTuning(state),
    },
    mana: state.player.mana,
    settings: {
      ntrEnabled: state.storyFlags[NTR_DISABLED_FLAG] !== true,
      envyGazeOwned: sinTalentActiveRank(state, 'envy.trunk.gaze') > 0,
      envyInfiltrationRank: sinTalentActiveRank(state, 'envy.mirror.infiltration'),
      lustDailyCapBonus: pactSocialBonus(state, 'dailyCap'),
      oralLustBonusPercent: sinOralLustBonusPercent(state),
    },
    spendCoherence: (amount) => {
      if (payment) useNpcAction(state, payment, () => undefined);
      else sinSpendCoherence(state, amount);
    },
    spendMana: (amount) => {
      // Le devis du geass a déjà débité les deux ressources ensemble.
      if (payment === 'geass') return;
      if (state.player.mana < amount) {
        throw new Error(`Il manque ${amount} de mana pour cet acte.`);
      }
      state.player.mana -= amount;
    },
  });
  for (const def of allNpcDefinitions()) {
    chain.register({
      id: def.id,
      name: def.name,
      adult: def.adult,
      cha: def.cha,
      ment: def.ment,
      rank: def.rank,
      oath: def.oath,
      factionId: def.factionId,
      holderId: def.holderId,
      holderPresent: holderPresent(state, def),
      essential: def.essential,
      questActive: def.questActive,
      outfitLayers: def.outfitLayers,
      hasArmor: def.hasArmor,
      lustResistance: def.lustResistance,
    });
  }
  chain.restore(ensureNpcSnapshot(state));
  chain.setDay(state.day);
  chain.setTick(state.clockTick());
  return chain;
}

/** Réécrit l'instantané dans l'état (journal tronqué) après les actions. */
export function commitNpcChain(state: GameState, chain: NpcBondChain): NpcChainSnapshot {
  const snapshot = chain.snapshot();
  state.npcs = { ...snapshot, journal: snapshot.journal.slice(-JOURNAL_KEEP) };
  return state.npcs;
}

export interface NpcsDto {
  readonly ntrEnabled: boolean;
  readonly envyGazeOwned: boolean;
  readonly npcs: readonly (NpcBondDto & {
    readonly role: string;
    readonly locationId: string | null;
    readonly tags: readonly string[];
    readonly services: readonly NpcServiceId[];
  })[];
}

export function npcsDto(state: GameState): NpcsDto {
  const chain = buildNpcChain(state);
  const quotes = new Map<string, ReturnType<typeof npcActionQuote>>();
  function pricedNpc(id: string) {
    const npc = chain.dto(id);
    const actions = npc.actions.map(action => {
      if (!quotes.has(action.id)) quotes.set(action.id, npcActionQuote(state, action.id));
      const quote = quotes.get(action.id);
      if (!quote) return action;
      return { ...action, cost: quote.label, enabled: action.enabled && !quote.reason, why: quote.reason ?? action.why };
    });
    return { ...npc, actions };
  }
  return {
    ntrEnabled: chain.settings.ntrEnabled,
    envyGazeOwned: chain.settings.envyGazeOwned,
    npcs: allNpcDefinitions().filter(def => def.id !== 'marraine' || (state.tsunadeDebt?.chapter ?? 0) >= 4).map((def) => ({
      ...pricedNpc(def.id),
      ...(def.assetDiscovered ? { assetDiscovered: true } : {}),
      role: def.role,
      locationId: def.locationId ?? null,
      tags: def.tags ?? [],
      services: def.services ?? [],
    })),
  };
}
