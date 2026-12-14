import {
  NpcBondChain,
  normalizeNpcChainSnapshot,
  type NpcBondDto,
  type NpcChainSnapshot,
} from '../../../../../packages/lust/src/index.js';
import { NPC_DEFINITIONS, type NpcServiceId } from '../../../../../packages/content/src/index.js';
import { sinTalentActiveRank } from '../sins/engine.js';
import type { GameState } from '../state/types.js';

/** Réglage joueur : coupe la chaîne NTR, remplace par le recrutement par dette. */
export const NTR_DISABLED_FLAG = 'ntr-disabled';

/** Journal conservé en sauvegarde : seuls les événements récents survivent. */
const JOURNAL_KEEP = 40;

export function ensureNpcSnapshot(state: GameState): NpcChainSnapshot {
  return state.npcs ?? normalizeNpcChainSnapshot(null, state.day);
}

/**
 * Reconstruit la chaîne pour un appel : entités du catalogue, instantané
 * persistant, stats de You (diplomatie = CHA, magie = MENT) et réglages
 * déduits des talents d'Envie appris et actifs.
 */
export function buildNpcChain(state: GameState): NpcBondChain {
  const chain = new NpcBondChain({
    day: state.day,
    hero: {
      cha: state.player.stats.diplomacy,
      ment: state.player.stats.magic,
    },
  });
  for (const def of NPC_DEFINITIONS) {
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
      holderPresent: def.holderPresent,
      essential: def.essential,
      questActive: def.questActive,
    });
  }
  chain.restore(ensureNpcSnapshot(state));
  chain.setDay(state.day);
  chain.setTick(state.clockTick());
  chain.setSettings({
    ntrEnabled: state.storyFlags[NTR_DISABLED_FLAG] !== true,
    envyGazeOwned: sinTalentActiveRank(state, 'envy.trunk.gaze') > 0,
    envyInfiltrationRank: sinTalentActiveRank(state, 'envy.mirror.infiltration'),
  });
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
  return {
    ntrEnabled: chain.settings.ntrEnabled,
    envyGazeOwned: chain.settings.envyGazeOwned,
    npcs: NPC_DEFINITIONS.map((def) => ({
      ...chain.dto(def.id),
      role: def.role,
      locationId: def.locationId ?? null,
      tags: def.tags ?? [],
      services: def.services ?? [],
    })),
  };
}
