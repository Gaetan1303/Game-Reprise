import { SOCIAL_ACTIONS } from '../../../../../packages/content/src/dialogue/actions.js';
import { npcLustActCommand } from '../commands/npc.js';
import { isPerkService, perkServiceStatus } from '../npc/perks.js';
import { npcAccessReason, npcLustContextReason } from '../world/navigation.js';
import { npcServiceDef } from '../../../../../packages/content/src/index.js';
import { NTR_TUNING } from '../../../../../packages/lust/src/bond.js';
import type { GameState } from '../state/types.js';
import { availableInfiltrationActions, npcsDto, npcActionQuote } from '../npc/chain.js';
import { npcBreakCommand, npcCorruptCommand, npcGeassCommand, npcInfiltrateCommand, npcPurifyCommand, npcRecruitDetteCommand, npcServiceCommand } from '../commands/npc.js';

type ContextResult = { line: string; actionScene?: { image: string; label: string; animation: 'geass' | 'lust' } };

/** Additional contextual commands, projected from the existing NPC catalogue. */
export function contextualDialogueActions(state: GameState, npcId: string) {
  const catalogue = npcsDto(state);
  const npc = catalogue.npcs.find(entry => entry.npcId === npcId)!;
  const entries: { id: string; label: string; category: string; cost: string; minutes: number; chance: number | null; enabled: boolean; disabledReason: string; requiresConfirmation: boolean; execute: () => ContextResult }[] = [];
  const add = (id: string, label: string, cost: string, enabled: boolean, reason: string, execute: () => ContextResult) => entries.push({ id: `context:${id}`, label, category: 'psychic', cost, minutes: 0, chance: null, enabled, disabledReason: reason, requiresConfirmation: true, execute });
  for (const action of npc.actions) {
    if (action.id === 'geass') add('geass', 'Geass', action.cost, action.enabled, action.why, () => npcGeassCommand(state, { npcId }));
    if (action.id === 'infiltrate') for (const option of availableInfiltrationActions(state, npc.discretion)) add(`infiltrate:${option}`, `Infiltration · ${option}`, action.cost, action.enabled, action.why, () => npcInfiltrateCommand(state, { npcId, action: option }));
    if (action.id === 'break') for (const outcome of npc.breakOptions ?? []) add(`break:${outcome}`, `Rupture · ${outcome}`, action.cost, action.enabled, action.why, () => npcBreakCommand(state, { npcId, outcome }));
  }
  if (npc.geassed && npc.geassAtDay !== null && state.day - npc.geassAtDay <= NTR_TUNING.geass.purificationWindowDays) {
    const quote = npcActionQuote(state, 'purify');
    const reason = npcAccessReason(state, npcId) || quote?.reason;
    add('purify', 'Purification', quote?.label ?? '', !reason, reason ?? '', () => npcPurifyCommand(state, { npcId }));
  }
  if (npc.corruptible) add('corrupt', 'Corrompre', '', !npcAccessReason(state, npcId), npcAccessReason(state, npcId) ?? '', () => npcCorruptCommand(state, { npcId }));
  if (!catalogue.ntrEnabled && npc.stealable) add('recruit', 'Recruter par dette', '', !npcAccessReason(state, npcId), npcAccessReason(state, npcId) ?? '', () => npcRecruitDetteCommand(state, { npcId }));
  for (const act of npc.acts) {
    if (SOCIAL_ACTIONS.some(action => action.act === act.id)) continue;
    const reason = npcLustContextReason(state, npcId) || (act.enabled ? '' : act.why);
    add('act:' + act.id, act.label, '', !reason, reason, () => npcLustActCommand(state, { npcId, act: act.id }));
    entries.at(-1)!.category = 'romantic';
  }
  for (const service of npc.services) {
    if (['quest', 'rumor', 'sell-information'].includes(service)) continue;
    const perk = isPerkService(service) ? perkServiceStatus(state, npcId, service) : null;
    if (perk && !perk.visible) continue;
    const def = perk ?? npcServiceDef(service);
    const reason = npcAccessReason(state, npcId, def.minutes) || perk?.reason;
    add('service:' + service, def.label, def.minutes + ' min', !reason, reason ?? '', () => npcServiceCommand(state, { npcId, service }));
    entries.at(-1)!.category = 'information';
    entries.at(-1)!.minutes = def.minutes;
  }
  return entries;
}
