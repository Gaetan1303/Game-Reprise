import { soulSpells } from './soulSpells.js';
export const slotLimits = { combat:6, trap:3, city:4, adventure:4, ritual:3, reaction:2 } as const;
export type SoulContext = keyof typeof slotLimits;
export function powerContext(id: string): SoulContext {
  if (soulSpells.some(s=>s.id === id)) return 'combat';
  if (id === 'laws.rune-enhancement') return 'trap';
  if (id.startsWith('souls.read-')) return 'adventure';
  if (id.includes('anchor')) return 'reaction';
  return /^(mind|shadows)\.|^hybrid\.passage$/.test(id) ? 'city' : 'ritual';
}
export function fitsTrap(id: string) {
  return soulSpells.some(s=>s.id===id && !['buff','heal'].includes(s.effect) && s.soulEffect!=='mirage' && s.soulEffect!=='dispel');
}
