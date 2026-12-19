import { applyPsycheHit, emitNpcEvent, NTR_TUNING, requireAdult, stageIndexFor,
  type NpcBondState, type NpcChainContext, type NpcEntity } from '../bond.js';
import { BROKEN_AT } from '../stages.js';
import { LustMachine } from '../machine.js';
import type { WoundSeverity } from '../wounds.js';
import type { ActTag, Domination, Dominator } from '../domination.js';
import { LUST_ACTS } from './lustActs.js';
import { LUST_ACT_LINES, pickLine } from './catalogue.js';
import { assertNtrEnabled } from './seduce.js';

export interface NpcLustActOptions {
  readonly act: ActTag;
  readonly tick: number;
  readonly machine: LustMachine;
  readonly domination?: Domination;
  readonly dominator?: Dominator;
  readonly roll: number;
}

export interface NpcLustActResult {
  readonly act: ActTag;
  readonly convoitise: number;
  readonly gain: number;
  readonly lustApplied: number;
  readonly lustAfter: number;
  readonly undressed: number;
  readonly armorBroken: boolean;
  readonly wound: WoundSeverity | null;
  readonly line: string;
}

export function npcLustAct(ctx: NpcChainContext, npc: NpcEntity, state: NpcBondState,
  options: NpcLustActOptions): NpcLustActResult {
  requireAdult(npc);
  try { assertNtrEnabled(ctx); }
  catch (error) { throw new Error(`« ${npc.name} » : ${(error as Error).message}`, { cause: error }); }
  if (ctx.deadIds.has(npc.id)) throw new Error(`« ${npc.name} » est morte : aucun acte LUST.`);
  if (!Object.hasOwn(LUST_ACTS, options.act)) throw new Error(`« ${npc.name} » : acte LUST inconnu « ${String(options.act)} » : refus explicite.`);
  const definition = LUST_ACTS[options.act];
  const required = { neutral: 0, curious: 1, attracted: 2, in_love: 3, yandere: 4 }[definition.requiredStage];
  if (stageIndexFor(state.attachment) < required && state.hypnoUntilTick <= options.tick) {
    throw new Error(`« ${npc.name} » : palier ${definition.requiredStage} ou hypnose active requis.`);
  }
  const layers = Math.max(0, Math.min(3, npc.outfitLayers ?? 2));
  if (options.act === 'undress' && state.undressed >= layers) throw new Error(`« ${npc.name} » est déjà entièrement dévêtue.`);
  if (options.act === 'armor-break' && npc.hasArmor !== true) throw new Error(`« ${npc.name} » ne porte pas d'armure.`);
  if (options.act === 'armor-break' && state.armorBroken) throw new Error(`« ${npc.name} » : armure déjà brisée.`);
  if (options.act === 'toy' && state.undressed < layers) throw new Error(`« ${npc.name} » : déshabillage complet requis.`);
  if (definition.manaCost > 0) {
    try { ctx.spendMana?.(definition.manaCost); }
    catch (error) { throw new Error(`« ${npc.name} » : ${(error as Error).message}`, { cause: error }); }
  }
  const remaining = Math.max(0, NTR_TUNING.lustAct.dailyCap - (ctx.dailyConvoitise.get(npc.id) ?? 0));
  if (remaining <= 0) throw new Error(`« ${npc.name} » : plafond quotidien d'actes atteint : réessaie demain.`);
  const gain = Math.min(definition.convoitise, remaining);
  ctx.dailyConvoitise.set(npc.id, (ctx.dailyConvoitise.get(npc.id) ?? 0) + gain);
  state.convoitise = Math.min(100, state.convoitise + gain);
  if (options.act === 'undress') state.undressed += 1;
  if (options.act === 'armor-break') state.armorBroken = true;
  const exposure = 1 + 0.25 * state.undressed;
  const covered = npc.hasArmor === true && !state.armorBroken && definition.family === 'act' ? 0.7 : 1;
  const magnitude = Math.round(definition.lust * exposure * covered);
  const before = options.machine.value;
  options.machine.add(magnitude, options.roll, npc.lustResistance ?? 0);
  const lustApplied = options.machine.value - before;
  if (before < BROKEN_AT && options.machine.value >= BROKEN_AT) {
    emitNpcEvent(ctx, 'NPC_LUST_BROKEN', npc.id, state.holderId, lustApplied);
  }
  applyPsycheHit(ctx, npc, state, definition.family === 'act'
    ? NTR_TUNING.psyche.lustActHit : Math.ceil(NTR_TUNING.psyche.lustActHit / 2));
  const wound = definition.wound
    ? options.machine.inflict(Math.floor(options.machine.max * 0.25), options.machine.max, options.roll)?.severity ?? null
    : null;
  let line = pickLine(LUST_ACT_LINES[options.act] ?? [], options.roll).replaceAll('{raider}', npc.name);
  if (options.domination !== undefined && options.dominator !== undefined) {
    const existing = options.domination.records.filter(record => record.raiderId === npc.id).at(-1);
    if (existing !== undefined) line = existing.acts[0]?.text ?? line;
    else {
      const result = options.domination.open({ dominator: options.dominator, outcome: 'raider-down', act: options.act, roll: options.roll });
      line = result.beat ?? line;
    }
  }
  return { act: options.act, convoitise: state.convoitise, gain, lustApplied,
    lustAfter: options.machine.value, undressed: state.undressed, armorBroken: state.armorBroken, wound, line };
}
