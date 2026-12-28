import { quotePower } from './resources.js';
import { scaledSpellMagnitude, spells, spellTargetMagnitudeMultiplier, type SpellDef } from '../../../../../packages/content/src/spells.js';
import { soulSpells } from '../../../../../packages/content/src/soulSpells.js';
import type { GameState } from '../state/types.js';
import type { RaidStatus } from '../../../../../packages/domain/src/models.js';
import { spellMagnitudeBonusPercent } from '../systems/hero.js';
import { sinLustMagnitudeBonusPercent, sinCombatDamagePercent } from '../sins/engine.js';
import { heritagePercentBonus } from './heritages.js';

export function combatSpellBonusPercent(state: GameState, spell: SpellDef, target: { statuses: readonly RaidStatus[]; lust: number; mana?: number }, tick: number, inBattle = true): number {
  const base = spellMagnitudeBonusPercent(state, spell.id);
  if (spell.effect === 'lust') {
    const bonus = base + sinLustMagnitudeBonusPercent(state);
    return (100 + bonus) * spellTargetMagnitudeMultiplier(spell, target.mana ?? 0) - 100;
  }
  if (spell.effect === 'control') {
    // Marionnettiste +15 % (avant résistance), Dominateur draconique −15 %,
    // Technomancien −10 %. L'hypnose des PNJ (dialogue) n'est pas concernée.
    return base + heritagePercentBonus(state, 'control-spell-power');
  }
  if (spell.effect === 'heal') {
    // Sanguinaire : +15 % aux soins reçus par les alliés blessés.
    // Héritier du Vide : −15 % aux soins qu'il lance.
    return base + heritagePercentBonus(state, 'ally-healing-received') +
      heritagePercentBonus(state, 'heal-shield-power');
  }
  if (spell.effect === 'buff') {
    // Héritier du Vide : −15 % aux protections qu'il lance.
    return base + heritagePercentBonus(state, 'heal-shield-power');
  }
  if (spell.effect === 'damage' && inBattle) {
    const sinBonus = Math.min(sinCombatDamagePercent(state, target, tick), Math.max(0, 60 - base));
    // Héritier du Vide : +15 % sur ses sorts de Vide offensifs (id `void.*`).
    const voidBonus = spell.id.startsWith('void.')
      ? heritagePercentBonus(state, 'void-spell-damage')
      : 0;
    return base + sinBonus + voidBonus;
  }
  return base;
}

export function combatSpellPreview(...args: Parameters<typeof combatSpellBonusPercent>) {
  const spell = args[1];
  const powerBonusPercent = combatSpellBonusPercent(...args);
  const magnitude = scaledSpellMagnitude(spell, powerBonusPercent);
  return {
    powerBonusPercent,
    magnitude: spell.effect === 'damage' || spell.effect === 'lust' ? Math.floor(magnitude) : magnitude,
  };
}

export const tutorialSpells: readonly SpellDef[] = [
  { ...spells.find(item => item.id === 'ember-bolt')!, id: 'tutorial-resonance', title: 'R\u00e9sonance r\u00e9siduelle' },
  { ...soulSpells.find(item => item.id === 'beasts.draconic-shell')!, id: 'tutorial-veil', title: 'Voile de la Cicatrice', tags: ['support', 'buff'] },
  { ...spells.find(item => item.id === 'spank')!, id: 'tutorial-absorption', title: 'Absorption r\u00e9siduelle', tags: ['mana-drain'], image: '/images/spells/mending-light.webp', magnitude: 0 },
];

export function raidSpellbook(state: GameState) {
  if (state.storyFlags.PROLOGUE_V04 && state.onboardingStage === 'first-raid') return [...tutorialSpells];
  const soul = state.player.soul;
  return [...spells.filter(s => state.preparedSpellIds.has(s.id)),
    ...soulSpells.filter(s => soul.coherence > 0 && (soul.prepared.includes(s.id) || soul.trapPrepared.includes(s.id))).map(s => {
      const signature = soul.active.find(id => id.split('.')[0] === s.id.split('.')[0]);
      const boost = (signature === 'blood.vital-trace' && s.effect === 'heal') ||
        (signature === 'blood.vampiric-trace' && s.soulEffect === 'marked') ||
        (signature === 'beasts.ember-trace' && s.soulEffect === 'roar') ||
        (signature === 'beasts.frost-trace' && s.soulEffect === 'shell') ||
        (signature === 'souls.spectral-echo' && s.soulEffect === 'summon') ||
        (signature === 'mind.psychic-resonance' && s.soulEffect === 'mirage') ||
        (signature === 'surface.solar-module' && s.effect === 'damage');
      const primordial = signature === 'void.primordial-trace' && s.soulEffect === 'dispel';
      const module = s.id.startsWith('surface.') && soul.mutations.includes('neural-circuit');
      const crystal = s.effect === 'heal' && soul.mutations.includes('crystal-blood');
      const frost = s.soulEffect === 'shell' && soul.mutations.includes('frost-scales');
      return { ...s, durationTicks:s.durationTicks + (frost ? 1 : 0), magnitude: s.magnitude * (boost || module ? 1.25 : 1) * (1 + 0.05 * ((soul.quality[signature ?? ''] ?? 1) - 1)),
        manaCost: Math.max(1,s.manaCost + (crystal ? 1 : 0) - (primordial ? 1 : 0)) };

    })];
}

export function spellPayment(state: GameState, spell: SpellDef, context: 'battle' | 'trap' | 'urban') {
  const action = `${context}:${spell.id}`;
  // Aucun nouveau coût implicite. Seuls des modificateurs explicites peuvent
  // ajouter de la Cohérence ou de la Résonance à un sort existant.
  const costs = [
    { resource: 'mana', amount: spell.manaCost },
    { resource: 'coherence', amount: 0 },
    { resource: 'resonance', amount: 0 },
  ] as const;
  const quote = quotePower(state, action, costs);
  const label = [`${quote.mana} PM`, quote.coherence && `${quote.coherence} COH`,
    quote.resonance && `${quote.resonance} Résonance`].filter(Boolean).join(' + ');
  return { action, costs, quote, label };
}
