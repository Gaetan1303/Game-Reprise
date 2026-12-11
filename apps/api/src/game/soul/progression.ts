import { soulSpells } from '../../../../../packages/content/src/soulSpells.js';
export const trainablePowers = new Set([
  ...soulSpells.map(p=>p.id), 'void.overload-pact', 'souls.spirit-anchor','surface.synthetic-interface',
  'souls.soul-library','mind.collective-resonance','surface.advanced-automation','shadows.shadow-network','laws.seal-network','beasts.primordial-incubation',
  'blood.blood-analysis','shadows.mirror-gaze','mind.memory-scramble',
]);

export const rankCosts = {
  II:{mastery:100,pg:1,ps:1}, III:{mastery:300,pg:2,ps:2},
  IV:{mastery:700,pg:2,ps:3}, V:{mastery:1500,pg:3,ps:5},
} as const;