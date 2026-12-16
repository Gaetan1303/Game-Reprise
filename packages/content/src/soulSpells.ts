import type { SpellDef } from './spells.js';
import { soulPowers } from './soul.js';

function spell(id: string, effect: SpellDef['effect'], magnitude: number, manaCost: number,
  cooldownTicks: number, durationTicks = 0, soulEffect?: SpellDef['soulEffect']): SpellDef {
  const title = soulPowers.find(power => power.id === id)?.title;
  if (!title) throw new Error('Unknown soul power: ' + id);
  return {id, title, effect, magnitude, manaCost, cooldownTicks, durationTicks, soulEffect,
    tags: ['soul'], requiredLevel: 1, image: `/images/icons/spells/${id.split('.')[1]}.webp`};
}
export const soulSpells: readonly SpellDef[] = [
  spell('blood.crimson-mark','debuff',0.15,1,3,2,'marked'),
  spell('blood.vital-transfer','heal',12,1,4),
  spell('blood.crimson-pact','buff',0.35,2,5,3,'linked'),
  spell('void.conceptual-rupture','damage',16,3,5),
  spell('blood.blood-fracture','damage',18,2,4),
  spell('beasts.abyssal-roar','buff',0.2,1,4,2,'roar'),
  spell('beasts.draconic-shell','buff',4,1,4,2,'shell'),
  spell('beasts.frost-breath','control',1,2,4,2,'slow'),
  spell('souls.spectral-echo','buff',6,2,5,2,'summon'),
  spell('souls.dead-guardian','buff',10,2,5,3,'summon'),
  spell('mind.mental-mirage','debuff',0.2,1,3,2,'mirage'),
  spell('mind.confusion','control',1,2,4,1),
  spell('laws.binding-rune','control',1,1,4,2,'slow'),
  spell('laws.prohibition-seal','control',1,2,5,2),
  spell('shadows.veil-strike','damage',14,1,3),
  spell('surface.kinetic-pulse','damage',20,2,3),
  spell('surface.aegis-jammer','debuff',0.35,2,4,2),
  spell('void.void-silence','debuff',1,2,5,0,'dispel'),
  spell('hybrid.vital-seal','heal',16,2,4),
  spell('hybrid.draconic-adaptation','buff',6,2,4,3,'shell'),
  spell('hybrid.organic-implant','buff',0.35,2,4,3,'roar'),
  spell('void.arcane-denial','debuff',2,2,5,0,'dispel'),
];
