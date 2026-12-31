import type { GameState } from '../state/types.js';
import { administer, rebuild, settleCore } from './core.js';
import { expeditionGroup, mobilize, resolveCampaign } from './campaign.js';
import { generate, sites } from './generation.js';
import { dispatch, treaty, scout } from './diplomacy.js';
import { consumeDayMinutes } from '../city/state.js';
import { CITY_CLOCK_CLOSE_MINUTE } from '../../../../../packages/domain/src/city.js';

export function versusCommand(state: GameState, action: string, payload: Readonly<Record<string, unknown>>) {
  if (state.surface.position !== 'helliyard' || state.activeRaid || state.city.pendingEvent || state.surface.travel ||
      state.dialogue?.status === 'ACTIVE' || state.narrativeStepId || state.onboardingStage !== 'day-one') {
    throw new Error('Gestion régionale indisponible.');
  }
  if (payload.version !== state.dungeon.version) throw new Error('Actualisez la carte.');
  if (action === 'versus-start') {
    generate(state, Number(payload.seed), Number(payload.count));
    return;
  }
  const world = state.versus;
  if (!world) throw new Error('Monde régional inactif.');
  const home = state.dungeon.id;
  const target = String(payload.target);
  if (action === 'versus-rebuild') rebuild(state);
  else if (action === 'versus-admin') administer(state, target, String(payload.operation), String(payload.buildingId));
  else if (action === 'versus-core') {
    if (!world.campaigns.some(c => c.from === home && c.id === payload.campaignId)) throw new Error('Résolution interdite.');
    settleCore(state, String(payload.campaignId), String(payload.outcome));
  } else if (action === 'versus-invade') {
    const group = payload.group === true ? expeditionGroup(state, home, target).map(s => s.id) : undefined;
    if (group && group.length < 2) throw new Error('Groupe indisponible.');
    mobilize(state, home, target, String(payload.unit), payload.manual === true, group);
  } else if (['versus-step', 'versus-auto', 'versus-withdraw'].includes(action)) {
    const campaign = world.campaigns.find(c => c.id === payload.campaignId && c.from === home);
    if (!campaign) throw new Error('Campagne inaccessible.');
    if (payload.targetId !== undefined && typeof payload.targetId !== 'string') throw new Error('Cible invalide.');
    resolveCampaign(state, campaign, action === 'versus-step' ? 'step' : action === 'versus-auto' ? 'auto' : 'withdraw', payload.targetId);
  } else if (action === 'versus-wait') {
    const next = world.campaigns.find(c => c.manual && !c.result);
    const minutes = Math.min(60, CITY_CLOCK_CLOSE_MINUTE - state.city.minuteOfDay,
      next ? next.due - world.resolved : Infinity);
    if (!minutes) throw new Error('La journée est terminée.');
    consumeDayMinutes(state, minutes);
  } else if (action === 'versus-scout') {
    if (!sites(state).some(p => p.id === target)) throw new Error('Zone inaccessible.');
    scout(state, target, String(payload.agentId));
  } else if (action === 'versus-treaty') {
    treaty(state, home, target, String(payload.kind));
  } else if (action === 'versus-send') {
    dispatch(state, home, target, String(payload.itemId), Number(payload.quantity));
  } else throw new Error('Commande régionale inconnue.');
}
