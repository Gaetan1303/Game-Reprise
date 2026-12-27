import { acquireMutation } from './mutations.js';
import { activeDegree, pactById, spiritualRules, talentActive } from './catalog.js';
import type { ArchitectureQuoteDto, SpiritualContribution, SpiritualLoadDto } from '../../../../../packages/contracts/src/hero-architecture.js';
import { soulSignatures } from '../../../../../packages/content/src/soul.js';
import type { GameState } from '../state/types.js';
import { availablePowers, capacity, pathOf, signatureLoad } from './architecture.js';
import { sanctuaryReason } from './access.js';

const SURCHARGE_CAPACITY = 20;

export const soulMinute = (state: GameState) => (state.day - 1) * 1440 + state.city.minuteOfDay;

export function beginFragmentation(state: GameState, minute: number) {
  const soul = state.player.soul;
  if (soul.debt) return;
  soul.debt = { nextLoss: minute };
  if (soul.coherence <= 40) acquireMutation(soul, 'parasite-memory', 'fragmentation', minute);
}

/** Les signatures portent déjà la charge de fondation des voies. */
export function resolveLoad(level: number, coherence: number, reserve: number, minute: number,
  sources: readonly SpiritualContribution[]): SpiritualLoadDto {
  const baseCapacity = capacity(level);
  const entries: SpiritualLoadDto['entries'] = [];
  const categories: SpiritualLoadDto['categories'] = { signature: 0, skill: 0, spell: 0, pact: 0 };
  const seen = new Set<string>();
  let gross = 0, used = 0, permanentBonus = 0, temporaryBonus = 0, maximum = 0;
  for (const source of sources) {
    const { category, id, load, reduction = 0, capacity: bonus = 0, resonanceMax = 0, until } = source;
    const instanceId = `${category}:${id}`;
    if (until !== undefined && until <= minute) continue;
    if (seen.has(instanceId)) throw new Error(`Contribution en double · ${instanceId}`);
    seen.add(instanceId);
    if (![load, reduction, bonus, resonanceMax, source.rank ?? 0, until ?? 0].every(Number.isSafeInteger) ||
        load < 0 || reduction < 0) throw new Error(`Contribution invalide · ${instanceId}`);
    const cost = Math.max(0, load - reduction);
    gross += load;
    used += cost;
    if (until === undefined) permanentBonus += bonus;
    else temporaryBonus += bonus;
    maximum += resonanceMax;
    categories[category] = (categories[category] ?? 0) + cost;
    entries.push({ ...source, instanceId, cost });
  }
  const violations: string[] = [];
  for (const entry of entries) {
    for (const rule of entry.modifiers ?? []) {
      if (rule.kind === 'excludes' && seen.has(`${rule.category}:${rule.id}`)) {
        violations.push(`${entry.title} incompatible avec ${rule.id}.`);
      }
      if (rule.kind !== 'limit') continue;
      const group = entries.filter(item => item.category === rule.category);
      const actual = rule.metric === 'load' ? categories[rule.category] ?? 0 :
        rule.metric === 'rank' ? Math.max(0, ...group.map(item => item.rank ?? 0)) : group.length;
      if (actual > rule.maximum) violations.push(`${entry.title} · limite ${rule.category} dépassée (${actual}/${rule.maximum}).`);
    }
  }
  const limit = Math.max(0, baseCapacity + permanentBonus + temporaryBonus);
  maximum = Math.max(0, maximum);
  return {
    baseCapacity, permanentBonus, temporaryBonus, bonusCapacity: limit - baseCapacity,
    capacity: limit, gross, reductions: gross - used, used, violations,
    available: Math.max(0, limit - used), excess: Math.max(0, used - limit),
    warning: used > limit * 0.8, coherence, entries, categories,
    resonanceResource: { current: Math.min(maximum, reserve), maximum },
  };
}

export function spiritualLoad(state: GameState, ids = state.player.soul.active, minute = soulMinute(state)): SpiritualLoadDto {
  const soul = state.player.soul;
  const sources: SpiritualContribution[] = [...new Set(ids)].map(id => {
    const signature = soulSignatures.find(entry => entry.id === id)!;
    const load = signatureLoad(id, {});
    return { id, title: `${signature.essence} · ${signature.title}`, category: 'signature',
      load, reduction: load - signatureLoad(id, soul.instanceMastery) };
  });
  if (soul.pactUntil !== null) sources.push({
    category: 'temporary', id: 'void.overload-pact', title: 'Pacte de surcharge',
    capacity: SURCHARGE_CAPACITY, load: 0, until: soul.pactUntil,
  });
  for (const contract of soul.contracts) {
    for (const talent of pactById(contract.id)?.talents ?? []) {
      if (talentActive(state, contract, talent)) sources.push({
        ...talent.spirit, category: 'talent', id: talent.id, title: talent.title,
      });
    }
    const degree = activeDegree(contract);
    if (degree) sources.push({ ...degree.spirit, category: 'pact', id: contract.id,
      title: pactById(contract.id)!.title, rank: contract.degree });
  }
  for (const { id, title, category, terms } of spiritualRules) {
    const { player } = state;
    let rank = 1;
    switch (category) {
      case 'heritage':
        if (!ids.some(signature => pathOf(signature) === id)) continue;
        break;
      case 'skill':
        if (!player.equippedSkillIds.includes(id)) continue;
        rank = player.skills[id];
        break;
      case 'spell':
        if (!state.preparedSpellIds.has(id) && !((soul.prepared.includes(id) || soul.trapPrepared.includes(id)) &&
            availablePowers({ ...soul, active: ids }).some(p => p.id === id))) continue;
        rank = player.spellRanks[id] ?? 1;
        break;
      case 'talent':
        rank = player.skills[id] ?? (soul.learned.includes(id) ? 1 : 0);
        if (!rank) continue;
        break;
      case 'sin':
        rank = player.sin.palierReached[id as keyof typeof player.sin.palierReached];
        if (!rank) continue;
        break;
      case 'npc':
      case 'entity': {
        const character = state.dungeon.characters.get(id);
        if (!character || ['dead', 'disappeared'].includes(character.status)) continue;
        // La règle doit aussi vérifier le lien explicite avec ce personnage.
        break;
      }
    }
    const contribution = terms(state, rank);
    if (contribution) sources.push({ ...contribution, id, category, title, rank });
  }
  return resolveLoad(state.player.level, soul.coherence, soul.resonanceResource, minute, sources);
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
  const immediate = spiritualLoad(state, ids);
  const proposed = spiritualLoad(state, ids, soulMinute(state) + minutes);
  const before = availablePowers(soul);
  const after = availablePowers({ ...soul, active: ids });
  const difference = (from: typeof before, to: typeof before) =>
    from.filter(power => !to.some(entry => entry.id === power.id)).map(power => power.title);
  const reason = sanctuaryReason(state) ??
    (state.activeView !== 'hero' && state.activeView !== 'sanctuary' ? 'Ouvrez la fiche du Sanctuaire.' :
      soul.operation || soul.ritual ? 'L’autel est occupé.' :
      !changes ? 'Architecture déjà active.' :
      immediate.violations.length ? immediate.violations.join(' ') :
      proposed.violations.length ? proposed.violations.join(' ') :
      immediate.excess ? 'Architecture incompatible avec la capacité.' :
      proposed.excess ? 'Le pacte expire avant la fin de la reconfiguration.' : null);
  const risks = proposed.temporaryBonus > 0 && proposed.used > proposed.baseCapacity + proposed.permanentBonus ?
    ['Cette configuration dépend de la surcharge. L’expiration du pacte peut fragmenter la Cicatrice.'] : [];
  return { current, proposed, minutes, gained: difference(after, before), lost: difference(before, after), risks, reason };
}
