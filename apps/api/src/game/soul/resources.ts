import { dungeonMaterials, spendMaterials } from '../systems/materials.js';
import { consumeDayMinutes } from '../city/state.js';
import { runInTransaction } from '../state/rollback.js';
import type { GameState } from '../state/types.js';
import { soulMinute, spiritualLoad } from './charge.js';

export type PowerCost =
  | { resource: 'coherence' | 'mana' | 'resonance' | 'minutes' | 'supplies'; amount: number }
  | { resource: 'gold'; amount: bigint }
  | { resource: 'item' | 'material'; id: string; amount: number };

function quantity(n: number) {
  if (!Number.isSafeInteger(n) || n < 0) throw new RangeError('Coût invalide.');
  return n;
}

export function quotePower(state: GameState, action: string, costs: readonly PowerCost[],
  load = spiritualLoad(state)) {
  const totals = { coherence: 0, mana: 0, resonance: 0, minutes: 0, supplies: 0, gold: 0n };
  const stock = { item: new Map<string, number>(), material: new Map<string, number>() };
  for (const cost of costs) {
    if (cost.resource === 'gold') {
      if (cost.amount < 0n) throw new RangeError('Coût invalide.');
      totals.gold += cost.amount;
    } else if ('id' in cost) {
      if (cost.amount === 0) continue;
      const group = stock[cost.resource];
      group.set(cost.id, quantity((group.get(cost.id) ?? 0) + quantity(cost.amount)));
    } else {
      totals[cost.resource] = quantity(totals[cost.resource] + quantity(cost.amount));
    }
  }
  for (const entry of load.entries) {
    for (const mod of entry.modifiers ?? []) {
      if (mod.kind === 'cost' && mod.action === action && costs.some(c => c.resource === mod.resource)) {
        totals[mod.resource] += mod.delta;
      }
    }
  }
  for (const key of ['mana', 'resonance', 'coherence'] as const) totals[key] = quantity(Math.max(0, totals[key]));
  let reason: string | undefined;
  if (totals.coherence > state.player.soul.coherence) reason = 'Pas assez de cohérence pour cet acte.';
  else if (totals.resonance > load.resonanceResource.current) reason = 'Résonance insuffisante.';
  else if (totals.gold > state.dungeon.gold) reason = 'Or insuffisant.';
  else if (totals.mana > state.player.mana) reason = 'Mana insuffisant.';
  else if (totals.supplies > dungeonMaterials(state)) reason = 'Matériaux insuffisants.';
  else if ([...stock.item].some(([id, n]) => !Object.hasOwn(state.itemStock, id) || state.itemStock[id] < n)) reason = 'Objet manquant.';
  else if ([...stock.material].some(([id, n]) =>
    (state.domainInventory.stacks.find(s => s.definitionId === id)?.quantity ?? 0) < n)) reason = 'Matériaux insuffisants.';
  else if (totals.minutes) {
    try { consumeDayMinutes({ ...state, city: { ...state.city } }, totals.minutes); }
    catch (error) { if (!(error instanceof Error)) throw error; reason = error.message; }
  }
  return { ...totals, gold: totals.gold.toString(), items: [...stock.item], materials: [...stock.material], reason };
}

/** Recalcule le devis serveur dans la transaction, sans accepter de totaux du client. */
export function usePower<T>(state: GameState, action: string, costs: readonly PowerCost[], effect: () => T) {
  return runInTransaction(state, () => {
    const quote = quotePower(state, action, costs);
    if (quote.reason) throw new Error(quote.reason);
    if (quote.gold !== '0') state.services.ledger.apply(state.dungeon, -BigInt(quote.gold), action);
    state.player.soul.coherence -= quote.coherence;
    state.player.soul.resonanceResource -= quote.resonance;
    state.player.mana -= quote.mana;
    for (const [id, n] of quote.items) state.itemStock[id] -= n;
    for (const [id, n] of quote.materials) {
      const stack = state.domainInventory.stacks.find(s => s.definitionId === id)!;
      stack.quantity -= n;
      if (!stack.quantity) state.domainInventory.stacks.splice(state.domainInventory.stacks.indexOf(stack), 1);
    }
    if (quote.materials.length) state.dungeon.materials = dungeonMaterials(state);
    if (quote.supplies) spendMaterials(state, quote.supplies);
    if (quote.minutes) consumeDayMinutes(state, quote.minutes);
    const result = effect();
    state.player.soul.resonanceResource = spiritualLoad(state).resonanceResource.current;
    return result;
  });
}

export interface RecoveryRule {
  event: string;
  amount: number;
  interval: number;
  allowed: (state: GameState) => boolean;
}

export function recoveryReason(state: GameState, rule: RecoveryRule) {
  const last = state.player.soul.recoveryMinutes[rule.event];
  if (!quantity(rule.interval) || !rule.allowed(state)) return 'Conditions de récupération non remplies.';
  if (last !== undefined && soulMinute(state) - last < rule.interval) return 'Récupération déjà utilisée pour cette période.';
}

export function recoverResonance(state: GameState, rule: RecoveryRule) {
  if (recoveryReason(state, rule)) return 0;
  const load = spiritualLoad(state);
  const soul = state.player.soul;
  const minute = soulMinute(state);
  let amount = quantity(rule.amount);
  for (const source of load.entries) {
    for (const mod of source.modifiers ?? []) {
      if (mod.kind === 'recovery' && mod.event === rule.event) amount += mod.delta;
    }
  }
  const { current, maximum } = load.resonanceResource;
  const gain = Math.min(maximum - current, quantity(Math.max(0, amount)));
  soul.recoveryMinutes[rule.event] = minute;
  soul.resonanceResource = current + gain;
  return gain;
}
