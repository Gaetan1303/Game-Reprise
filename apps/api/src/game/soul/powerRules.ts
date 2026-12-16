import { powerContext, fitsTrap, slotLimits } from '../../../../../packages/content/src/soulContexts.js';
import { soulPowers } from '../../../../../packages/content/src/soul.js';
import type { GameState } from '../state/types.js';
import { heroPreparedSpellLimit } from '../systems/hero.js';
import { preparationReason } from './access.js';
import { availablePowers, pathOf } from './architecture.js';
import { rankCosts, trainablePowers } from './progression.js';

const intermediateKnown = (ids: string[], path: string) => soulPowers.some(power =>
  pathOf(power.id) === path && power.rank === 'II' && ids.includes(power.id));

export function soulLearning(state: GameState, id: unknown) {
  const power = soulPowers.find(p => p.id === id && !p.id.startsWith('hybrid.'));
  if (!power || power.rank === 'I' || !trainablePowers.has(power.id)) return null;
  const soul = state.player.soul;
  const path = pathOf(power.id);
  const cost = rankCosts[power.rank];
  const requirements = [
    { label: 'Voie active', met: soul.active.some(s => pathOf(s) === path) },
    { label: `${cost.mastery} de maîtrise`, met: (soul.mastery[path] ?? 0) >= cost.mastery },
    { label: `${cost.pg} PG`, met: state.player.skillPoints >= cost.pg },
    { label: `${cost.ps} PS de la voie`, met: (soul.specialization[path] ?? 0) >= cost.ps },
  ];
  const rankThree = power.rank === 'III' ? [
    { label: 'Un fragment de la voie analysé', met: soul.analyzed.some(s => pathOf(s) === path) },
    { label: 'Un talent intermédiaire de la voie appris', met: intermediateKnown(soul.learned, path) },
  ] : [];
  const rankThreeBlocked = rankThree.some(requirement => !requirement.met);
  const reason = rankThreeBlocked ? 'Analysez un fragment de cette voie et apprenez un talent intermédiaire.' :
    soul.learned.includes(power.id) ? 'Talent déjà appris.' :
    requirements.find(requirement => !requirement.met)?.label;
  return { power, path, cost, requirements: [...requirements, ...rankThree], reason, rankThreeBlocked };
}

export function soulTalentReset(state: GameState, id: unknown) {
  const soul = state.player.soul;
  const power = soulPowers.find(entry => entry.id === id);
  if (!power || power.rank === 'I' || power.id.startsWith('hybrid.') ||
      !trainablePowers.has(power.id) || !soul.learned.includes(power.id)) return null;
  const path = pathOf(power.id);
  const known = soul.learned.filter(entry => entry !== power.id);
  const dependents = power.rank === 'II' && !intermediateKnown(known, path) ?
    soulPowers.filter(entry => entry.rank === 'III' && pathOf(entry.id) === path && known.includes(entry.id)) : [];
  const removed = [power, ...dependents];
  const refund = removed.reduce((total, entry) => {
    if (entry.rank === 'I') return total;
    return { pg: total.pg + rankCosts[entry.rank].pg, ps: total.ps + rankCosts[entry.rank].ps };
  }, { pg: 0, ps: 0 });
  return { path, removed, refund, reason: preparationReason(state) };
}

export function soulPreparation(state: GameState, id: string, requestedContext: unknown, available = availablePowers(state.player.soul)) {
  const soul = state.player.soul;
  const context = powerContext(id);
  const trap = requestedContext === 'trap' && context !== 'trap';
  const list = trap ? soul.trapPrepared : soul.prepared;
  const index = list.indexOf(id);
  const used = trap ? list.length : list.filter(other => powerContext(other) === context).length;
  const limit = slotLimits[trap ? 'trap' : context];
  const reason = preparationReason(state) ?? (!available.some(p => p.id === id) ? 'Pouvoir indisponible.' :
    trap && !fitsTrap(id) ? 'Pouvoir incompatible avec les pièges.' :
    index < 0 && used >= limit ? 'Les emplacements de ce contexte sont pleins.' : undefined);
  return { list, index, reason };
}

export function classicSpellPreparation(state: GameState, id: string) {
  const prepared = state.preparedSpellIds.has(id);
  const limit = heroPreparedSpellLimit(state);
  const reason = preparationReason(state) ?? (!state.knownSpellIds.has(id) ? 'Apprenez d’abord ce sort.' :
    prepared && state.preparedSpellIds.size <= 1 ? 'Gardez au moins un sort classique préparé.' :
    !prepared && state.preparedSpellIds.size >= limit ? `Grimoire complet · ${limit} emplacements.` : undefined);
  return { prepared, reason };
}
