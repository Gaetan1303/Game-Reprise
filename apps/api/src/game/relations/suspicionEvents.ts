import {
  SUSPICION_EVENT_DEFINITIONS,
  suspicionEventsFor,
  type SuspicionCityEffect,
  type SuspicionEventDef,
} from '../../../../../packages/content/src/index.js';
import { cityChannelRandom, drawEvent } from '../../../../../packages/sim/src/index.js';
import { applyCityEffects } from '../city/lifecycle.js';
import { ensureCityState, pushCityLog } from '../city/state.js';
import type { GameState } from '../state/types.js';
import type { SocialContext } from './context.js';
import { applyRelationDelta, recordInteraction } from './engine.js';
import { SUSPICION_TIERS } from './suspicion.js';
import type { SocialRelation } from './types.js';

export interface SuspicionEventResolution {
  eventId: string;
  tier: number;
  title: string;
  /** Narration à ajouter à la conversation. */
  line: string;
}

function fill<T extends { type: string }>(effect: T, npcName: string): T {
  return effect.type === 'log' && 'message' in effect
    ? ({ ...effect, message: String((effect as { message: string }).message).replaceAll('{npc}', npcName) } as T)
    : effect;
}

/**
 * Événement d'un palier de suspicion 1 à 4, tiré dans le catalogue de contenu
 * (`SUSPICION_EVENT_DEFINITIONS`) selon la présence de témoins. Applique les conséquences
 * relationnelles, les effets de ville (réputation, journal) et journalise l'événement.
 * Retourne `null` pour le palier 0 ou 5 (l'incident relève de `resolveIncident`).
 */
export function resolveSuspicionTierEvent(
  state: GameState,
  relation: SocialRelation,
  context: SocialContext,
  npcName: string,
  tier: number,
): SuspicionEventResolution | null {
  if (!Number.isInteger(tier) || tier < 1 || tier > 4) return null;
  const city = ensureCityState(state);
  const pool = suspicionEventsFor(tier, context.witnesses > 0);
  const rng = cityChannelRandom(city, 'suspicion-event', state.day);
  const event: SuspicionEventDef | undefined = drawEvent(pool, rng);
  city.rngCounter += 1;
  if (event === undefined) return null;

  const line = event.text.replaceAll('{npc}', npcName);
  for (const change of event.relation) {
    applyRelationDelta(state, relation.subjectId, relation.targetId, {
      dimension: change.dimension,
      delta: change.delta,
      reason: `suspicion : ${event.id}`,
    });
  }
  pushCityLog(city, state.day, 'suspicion-event', line, state.nextId);
  if (event.effects.length > 0) {
    const effects: readonly SuspicionCityEffect[] = event.effects.map((effect) => fill(effect, npcName));
    applyCityEffects(state, city, effects, `suspicion:${event.id}`);
  }
  recordInteraction(
    state,
    relation,
    'suspicion',
    `Suspicion « ${SUSPICION_TIERS[tier]!.label} » : ${event.title}.`,
    () => state.nextId(),
  );
  return { eventId: event.id, tier, title: event.title, line };
}

/** Pour les tests et la doc : tous les identifiants du catalogue. */
export const SUSPICION_EVENT_IDS: readonly string[] = SUSPICION_EVENT_DEFINITIONS.map((event) => event.id);
