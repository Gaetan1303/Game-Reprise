import type { ArchitectureQuoteDto, SpiritualLoadDto } from '../../../../../packages/contracts/src/hero-architecture.js';
import { soulSignatures } from '../../../../../packages/content/src/soul.js';
import type { GameState } from '../state/types.js';
import { architectureLoad, availablePowers, capacity, signatureLoad } from './architecture.js';
import { sanctuaryReason } from './access.js';

const SURCHARGE_CAPACITY = 20;

export const soulMinute = (state: GameState) => (state.day - 1) * 1440 + state.city.minuteOfDay;

export function spiritualCapacity(level: number, pactUntil: number | null, minute: number) {
  return capacity(level) + (pactUntil !== null && pactUntil > minute ? SURCHARGE_CAPACITY : 0);
}

export function spiritualLoad(state: GameState, ids = state.player.soul.active, minute = soulMinute(state)): SpiritualLoadDto {
  const soul = state.player.soul;
  const baseCapacity = capacity(state.player.level);
  const limit = spiritualCapacity(state.player.level, soul.pactUntil, minute);
  const entries = [...new Set(ids)].map(id => {
    const signature = soulSignatures.find(entry => entry.id === id)!;
    return {
      id,
      title: `${signature.essence} · ${signature.title}`,
      category: 'signature' as const,
      cost: signatureLoad(id, soul.instanceMastery),
    };
  });
  const used = entries.reduce((sum, entry) => sum + entry.cost, 0);
  return {
    baseCapacity, bonusCapacity: limit - baseCapacity, capacity: limit, used,
    available: Math.max(0, limit - used), excess: Math.max(0, used - limit),
    warning: used / limit > 0.8, coherence: soul.coherence, entries,
    categories: { signature: used, skill: 0, spell: 0, pact: 0 },
  };
}

export function configurationIds(state: GameState, input: unknown): string[] | null {
  const { assimilated } = state.player.soul;
  if (!Array.isArray(input) || input.length > assimilated.length ||
      !input.every(id => typeof id === 'string' && assimilated.includes(id)) ||
      new Set(input).size !== input.length) return null;
  return [...input];
}

export function architectureQuote(state: GameState, input: unknown): ArchitectureQuoteDto {
  const soul = state.player.soul;
  const current = spiritualLoad(state);
  const ids = configurationIds(state, input);
  if (ids === null) {
    return { current, proposed: null, minutes: 0, gained: [], lost: [], risks: [], reason: 'Choisissez des signatures assimilées distinctes.' };
  }
  const changes = ids.filter(id => !soul.active.includes(id)).length + soul.active.filter(id => !ids.includes(id)).length;
  const minutes = changes === 0 ? 0 : changes === 1 ? 60 : (changes + 1) * 60;
  const proposed = spiritualLoad(state, ids, soulMinute(state) + minutes);
  const before = availablePowers(soul);
  const after = availablePowers({ ...soul, active: ids });
  const difference = (from: typeof before, to: typeof before) =>
    from.filter(power => !to.some(entry => entry.id === power.id)).map(power => power.title);
  const reason = sanctuaryReason(state) ??
    (state.activeView !== 'hero' && state.activeView !== 'sanctuary' ? 'Ouvrez la fiche du Sanctuaire.' :
      soul.operation || soul.ritual ? 'L’autel est occupé.' :
      !changes ? 'Architecture déjà active.' :
      architectureLoad(ids, soul.instanceMastery) > current.capacity ? 'Architecture incompatible avec la capacité.' :
      proposed.excess ? 'Le pacte expire avant la fin de la reconfiguration.' : null);
  const risks = proposed.bonusCapacity && proposed.used > proposed.baseCapacity ?
    ['Cette configuration dépend de la surcharge. L’expiration du pacte peut fragmenter la Cicatrice.'] : [];
  return { current, proposed, minutes, gained: difference(after, before), lost: difference(before, after), risks, reason };
}
