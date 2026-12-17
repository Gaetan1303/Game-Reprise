/**
 * Répliques des PNJ : la source canonique est `packages/content/src/dialogue/npcLines.ts`.
 * Ce module reste le point d'entrée du moteur de dialogue (aucune réplique ici).
 */
export type { NpcVoice, NpcLineKind } from '../../../../../packages/content/src/dialogue/npcLines.js';
export {
  NPC_VOICES,
  GENERIC_VOICE,
  npcVoice,
  pickNpcLine,
  pickServiceLine,
} from '../../../../../packages/content/src/dialogue/npcLines.js';
