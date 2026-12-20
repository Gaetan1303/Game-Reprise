import { addMaterials } from '../systems/materials.js';
import { essenceFactions } from '../../../../../packages/content/src/soulFactions.js';
import { soulSignatures } from '../../../../../packages/content/src/soul.js';
import type { GameState } from '../state/types.js';
import { activeHybrids, gainMastery, pathOf, prepared } from './architecture.js';
import { CITY_ACTION_MINUTES } from '../../../../../packages/content/src/city/balance.js';

export function explorationMinutes(state: GameState) {
  const soul = state.player.soul;
  return CITY_ACTION_MINUTES.explore - (prepared(soul,'shadows.shadow-step') ? 10 : 0) -
    (prepared(soul,'hybrid.passage') ? 15 : 0) - (soul.active.includes('shadows.umbral-trace') ? 5 : 0);
}
export function citySoulOutcome(state: GameState, action: string) {
  const soul = state.player.soul;
  if (!soul.origin) return;
  if (action === 'city-explore') {
    for (const id of ['shadows.shadow-step','hybrid.passage']) {
      if (prepared(soul,id)) gainMastery(state,id.startsWith('hybrid.')?'laws':'shadows',5);
    }
    if (prepared(soul,'shadows.mirror-gaze') && state.searchHeat > 0) {
      state.searchHeat--; gainMastery(state,'shadows',5);
    }
  }
  if (action === 'city-explore' && state.city.pendingEvent && (soul.active.includes('shadows.mirror-shard') || soul.mutations.includes('hydra-eyes'))) state.storyClues++;
  if (action === 'city-resolve-event' && soul.mutations.includes('parasite-memory')) {
    state.storyClues++; soul.coherence = Math.max(0,soul.coherence-1);
  }
  if (action==='city-infiltrate' && prepared(soul,'shadows.shadow-network')) { state.storyClues++; gainMastery(state,'shadows',5); }
  if (action === 'city-resolve-event') {
    if (prepared(soul,'mind.collective-resonance')) { state.city.stability=Math.min(100,state.city.stability+2); gainMastery(state,'mind',5); }
    if (prepared(soul,'souls.read-remnants')) {
      state.storyClues += soul.active.includes('souls.funeral-imprint') ? 2 : 1;
      gainMastery(state,'souls',15);
    }
    if (prepared(soul,'mind.emotional-reading') && state.city.infamy > 0) {
      state.city.infamy = Math.max(0,state.city.infamy - (soul.active.includes('mind.mnemonic-trace') ? 2 : 1));
      gainMastery(state,'mind',15);
    }
    if (prepared(soul,'mind.memory-scramble') && state.city.infamy > 0) {
      state.city.infamy--; gainMastery(state,'mind',5);
    }
  }
}
export function soulMasteryForWork(state: GameState, action: string) {
  const soul = state.player.soul;
  if (action === 'construct-building' || action === 'upgrade-building') {
    if (prepared(soul,'surface.structural-diagnostics')) {
      state.storyClues++; gainMastery(state,'surface',20);
    }
  }
  if (action === 'craft-item' && prepared(soul,'surface.synthetic-interface')) {
    state.player.energy = Math.min(10,state.player.energy+1);
    gainMastery(state,'surface',5);
  }
  if (action==='craft-item' && prepared(soul,'surface.advanced-automation')) addMaterials(state,2);
  if (action==='upgrade-research' && prepared(soul,'souls.soul-library')) { state.storyClues+=2; gainMastery(state,'souls',5); }
  if (action === 'upgrade-research' && soul.active.length) {
    gainMastery(state,pathOf(soul.active[0]!),20);
  }
}

export function audienceFactions(state: GameState) {
  const soul = state.player.soul;
  const factions = new Set<string>();
  for (const signature of soulSignatures) {
    const faction = essenceFactions[signature.essence];
    if (faction && soul.active.includes(signature.id)) factions.add(faction);
  }
  if (soul.pactUntil || activeHybrids(soul).length) factions.add('Conclave');
  if (soul.mutations.length) factions.add('Transfuges');
  return [...factions];
}
