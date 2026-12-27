import type { ActTag } from '../domination.js';
import { BOND_STAGES, NTR_TUNING, stageIndexFor, type BondStageId, type NpcBondState, type NpcEntity } from '../bond.js';

export type LustActFamily = 'foreplay' | 'act';

export interface LustActDefinition {
  readonly id: ActTag;
  readonly label: string;
  readonly family: LustActFamily;
  readonly convoitise: number;
  readonly lust: number;
  readonly requiredStage: BondStageId;
  readonly manaCost: number;
  readonly wound: boolean;
}

function act(id: ActTag, label: string, family: LustActFamily, lust: number,
  requiredStage: BondStageId, manaCost = 0, wound = false): LustActDefinition {
  return { id, label, family, convoitise: NTR_TUNING.convoitisePerAct[id], lust, requiredStage, manaCost, wound };
}

export const LUST_ACTS: Readonly<Record<ActTag, LustActDefinition>> = Object.freeze({
  tease: act('tease', 'Aguicher', 'foreplay', 6, 'attracted'),
  kiss: act('kiss', 'Embrasser', 'foreplay', 8, 'attracted'),
  spank: act('spank', 'Fesser', 'foreplay', 9, 'attracted', 0, true),
  undress: act('undress', 'Déshabiller', 'foreplay', 10, 'attracted'),
  'armor-break': act('armor-break', 'Briser l’armure', 'foreplay', 12, 'attracted', 0, true),
  'magic-touch': act('magic-touch', 'Toucher magique', 'foreplay', 14, 'curious', 1),
  toy: act('toy', 'Jouet', 'act', 16, 'in_love'),
  oral: act('oral', 'Bouche', 'act', 18, 'attracted'),
  breast: act('breast', 'Poitrine', 'act', 20, 'attracted'),
  vaginal: act('vaginal', 'Sexe', 'act', 24, 'attracted'),
  anal: act('anal', 'Derrière', 'act', 26, 'attracted', 0, true),
  bondage: act('bondage', 'Entrave', 'act', 22, 'attracted', 0, true),
  cum: act('cum', 'Finition', 'act', 28, 'attracted'),
});

/** Shared gate for the resolver and the NPC action DTO. */
export function lustActBlockReason(npc: NpcEntity, state: NpcBondState, actId: ActTag,
  context: { dead: boolean; enabled: boolean; tick: number; dailyUsed: number; dailyCapBonus?: number; mana?: number }): string {
  const definition = LUST_ACTS[actId];
  if (context.dead) return `${npc.name} est morte.`;
  if (!context.enabled) return `${npc.name} : chaîne NTR désactivée.`;
  const current = BOND_STAGES.findIndex(stage => stage.id === definition.requiredStage);
  const actual = stageIndexFor(state.attachment);
  if (actual < current && state.hypnoUntilTick <= context.tick) return `${npc.name} : palier ${definition.requiredStage} ou hypnose active requis.`;
  const layers = Math.max(0, Math.min(3, npc.outfitLayers ?? 2));
  if (actId === 'undress' && state.undressed >= layers) return `${npc.name} est déjà entièrement dévêtue.`;
  if (actId === 'armor-break' && npc.hasArmor !== true) return `${npc.name} ne porte pas d'armure.`;
  if (actId === 'armor-break' && state.armorBroken) return `${npc.name} : armure déjà brisée.`;
  if (actId === 'toy' && state.undressed < layers) return `${npc.name} : déshabillage complet requis.`;
  if (context.dailyUsed >= NTR_TUNING.lustAct.dailyCap + (context.dailyCapBonus ?? 0)) return `${npc.name} : plafond quotidien d'actes atteint : réessaie demain.`;
  if (context.mana !== undefined && definition.manaCost > context.mana) return `${npc.name} : mana insuffisant.`;
  return '';
}
