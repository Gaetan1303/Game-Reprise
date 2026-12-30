import type { GameState } from '../state/types.js';
import type { Effect, Node, Scalar } from '../narrative/types.js';
import {
  registerEffect,
  registerNodeHandler,
  registerPredicate,
} from '../narrative/engine.js';
import { getScenario, registerScenario } from '../narrative/registry.js';
import { currentGameState } from '../narrative/runtime.js';
import { rememberNarrative } from '../narrative/memory.js';
import {
  listAutonomousTemplates,
  registerAutonomousActivation,
  registerAutonomousTemplate,
} from '../narrative/autonomousRegistry.js';
import { listInstances as listNarrativeInstances } from '../narrative/state.js';
import {
  subscribeNarrativeEvents,
  type NarrativeEventSubscriber,
} from '../narrative/events.js';
import { setStoryFlag } from '../systems/narrative.js';
import { applyRelationDelta } from '../relations/engine.js';
import { YOU_CHARACTER_ID } from '../relations/types.js';
import { cityChannelRandom } from '../../../../../packages/sim/src/index.js';
import { startTravel } from '../world/activities.js';
import { ownerlessBladeScenario } from './ownerlessBladeScenario.js';
import {
  OWNERLESS_BLADE_SCENARIO_ID,
  OWNERLESS_COMPLETED_FLAG,
  OWNERLESS_ABANDONED_FLAG,
  OWNERLESS_UNLOCK_FLAGS,
} from './ownerlessBladeAccess.js';

const memoryVisibility = (value: Scalar): 'public' | 'player' | 'private' =>
  value === 'public' || value === 'private' ? value : 'player';

const scalarString = (value: Scalar | undefined, fallback: string): string =>
  typeof value === 'string' && value.length > 0 ? value : fallback;

function requireState(): GameState {
  const state = currentGameState();
  if (!state) throw new Error('La quête Ownerless Blade nécessite une partie active.');
  return state;
}

function ownerlessFlagPredicate(_ctx: unknown, _id: string, args: Record<string, Scalar>): boolean {
  const state = currentGameState();
  if (!state || typeof args.flag !== 'string') return false;
  return state.storyFlags[args.flag] === true;
}

function discoverEffect(ctx: { instance: { id: string }; minute: number }, effect: Effect): boolean {
  const state = requireState();
  const flag = scalarString(effect.args.flag, '');
  if (!flag) return false;
  const fact = scalarString(effect.args.fact, 'fait');
  const subject = scalarString(effect.args.subject, flag);
  const type = scalarString(effect.args.type, 'indice');
  const value = effect.args.value ?? true;
  const confirmed = effect.args.confirmed === true;
  setStoryFlag(state, flag);
  rememberNarrative({
    id: `ownerless:memory:${flag}`,
    type,
    subject,
    participants: [YOU_CHARACTER_ID],
    source: { instanceId: ctx.instance.id },
    minute: ctx.minute,
    importance: typeof effect.args.importance === 'number' ? effect.args.importance : 2,
    visibility: memoryVisibility(effect.args.visibility),
    facts: [{ key: fact, value, confirmed }],
  });
  return true;
}

function relationEffect(_ctx: unknown, effect: Effect): boolean {
  const state = requireState();
  const npc = scalarString(effect.args.npc, '');
  const delta = typeof effect.args.delta === 'number' ? effect.args.delta : 0;
  if (!npc) return false;
  applyRelationDelta(state, YOU_CHARACTER_ID, npc, { dimension: 'trust', delta, reason: 'ownerless-blade' });
  return true;
}

function resolveEffect(_ctx: unknown, effect: Effect): boolean {
  const state = requireState();
  const trajectory = scalarString(effect.args.trajectory, '');
  const unlockFlags = {
    peace: OWNERLESS_UNLOCK_FLAGS.peace,
    black: OWNERLESS_UNLOCK_FLAGS.blackOrder,
    war: OWNERLESS_UNLOCK_FLAGS.clanWar,
    silence: OWNERLESS_UNLOCK_FLAGS.palace,
  } as const;
  if (!(trajectory in unlockFlags)) return false;
  setStoryFlag(state, OWNERLESS_COMPLETED_FLAG);
  setStoryFlag(state, `OWNERLESS_ROUTE_${trajectory.toUpperCase()}`);
  setStoryFlag(state, unlockFlags[trajectory as keyof typeof unlockFlags]);
  return true;
}

export function ownerlessBladeSkillCheck(
  _ctx: { instance: { id: string; visit: number }; minute: number },
  node: Node,
): { type: 'continue'; nodeId?: string } | { type: 'error'; message: string } {
  if (node.config?.quest !== OWNERLESS_BLADE_SCENARIO_ID) return { type: 'continue' };
  const state = currentGameState();
  if (!state) return { type: 'error', message: 'La compétence nécessite une partie active.' };
  const stat = scalarString(node.config.stat as Scalar, 'espionage');
  const difficulty = typeof node.config.difficulty === 'number' ? node.config.difficulty : 10;
  const successNode = scalarString(node.config.successNode as Scalar, '');
  const failureNode = scalarString(node.config.failureNode as Scalar, '');
  if (!successNode || !failureNode) return { type: 'error', message: 'Skill-check Ownerless Blade incomplet.' };
  if (!state.city) return { type: 'error', message: 'La compétence nécessite l’horloge de la ville.' };
  const stats = state.player.stats as unknown as Record<string, unknown>;
  const statValue = typeof stats[stat] === 'number' ? stats[stat] as number : 0;
  const random = cityChannelRandom(state.city, 'event-choice', state.day);
  state.city.rngCounter += 1;
  const roll = Math.floor(random() * 20) + 1;
  const target = statValue + roll >= difficulty ? successNode : failureNode;
  return { type: 'continue', nodeId: target };
}

function ownerlessTravelNode(
  _ctx: unknown,
  node: Node,
): { type: 'continue' } | { type: 'wait'; wait: { eventType: string; correlationId: string; onDeadline: 'continue' } } | { type: 'error'; message: string } {
  if (node.config?.quest !== OWNERLESS_BLADE_SCENARIO_ID) return { type: 'continue' };
  const state = requireState();
  const to = scalarString(node.config.to as Scalar, '');
  const correlationId = scalarString(node.config.correlationId as Scalar, '');
  if (!to || !correlationId) return { type: 'error', message: 'Déplacement Ownerless Blade incomplet.' };
  try {
    startTravel(state, to, { narrativeCorrelationId: correlationId });
  } catch (error) {
    return { type: 'error', message: error instanceof Error ? error.message : 'Déplacement impossible.' };
  }
  if (state.surface.travel) {
    return { type: 'wait', wait: { eventType: 'LOCATION_ENTERED', correlationId, onDeadline: 'continue' } };
  }
  return { type: 'continue' };
}

const autonomousTemplates = [
  {
    id: 'ownerless-gil-departure',
    version: 1,
    eventType: 'PERSON_STATUS_CHANGED',
    correlationId: 'ownerless:gil:departure',
    priority: 5,
    enabled: true,
    when: { op: 'memory', type: 'témoignage', subject: 'gil', confirmed: false },
    bindings: {
      person: { op: 'literal', value: 'gil' },
      status: { op: 'literal', value: 'absent' },
    },
    cooldownMinutes: 1_440,
    maxRepeats: 1,
  },
  {
    id: 'ownerless-rumor-spread',
    version: 1,
    eventType: 'NARRATIVE_RUMOR_SPREAD',
    correlationId: 'ownerless:rumor',
    priority: 4,
    enabled: true,
    when: { op: 'memory', type: 'rumeur', subject: 'ownerless', confirmed: false },
    bindings: { source: { op: 'literal', value: 'bas-fonds' } },
    cooldownMinutes: 720,
    maxRepeats: 2,
  },
  {
    id: 'ownerless-council-summons',
    version: 1,
    eventType: 'NARRATIVE_APPOINTMENT',
    correlationId: 'ownerless:council',
    priority: 6,
    enabled: true,
    when: { op: 'memory', type: 'accord', subject: 'conseil', confirmed: true },
    bindings: {
      place: { op: 'literal', value: 'salle-du-conseil' },
      minute: { op: 'minute' },
    },
    cooldownMinutes: 1_440,
    maxRepeats: 1,
  },
  {
    id: 'ownerless-verite-revealed',
    version: 1,
    eventType: 'NARRATIVE_REVELATION',
    correlationId: 'ownerless:verite',
    priority: 7,
    enabled: true,
    when: { op: 'memory', type: 'révélation', subject: 'bête-royale', confirmed: true },
    bindings: {
      subject: { op: 'literal', value: 'Bête royale' },
      sleeping: { op: 'literal', value: true },
    },
    cooldownMinutes: 0,
    maxRepeats: 1,
  },
] as const;

function ownerlessTemplateActive(): boolean {
  const state = currentGameState();
  if (!state || state.storyFlags[OWNERLESS_COMPLETED_FLAG] || state.storyFlags[OWNERLESS_ABANDONED_FLAG]) return false;
  return listNarrativeInstances().some(instance =>
    instance.scenarioId === OWNERLESS_BLADE_SCENARIO_ID &&
    (instance.status === 'active' || instance.status === 'waiting'));
}

function registerOwnerlessActivations(): void {
  for (const template of autonomousTemplates) {
    registerAutonomousActivation(template.id, ownerlessTemplateActive);
  }
}

function ensureAutonomousTemplates(): void {
  const registered = new Set(listAutonomousTemplates().map(template => template.id));
  for (const template of autonomousTemplates) {
    if (!registered.has(template.id)) registerAutonomousTemplate(template);
  }
}

const ownerlessEventSubscriber: NarrativeEventSubscriber = event => {
  const state = currentGameState();
  if (!state) return;
  if (event.correlationId === 'ownerless:gil:departure') {
    setStoryFlag(state, 'OWNERLESS_GIL_DEPARTED');
    rememberNarrative({
      id: 'ownerless:memory:gil-departure',
      type: 'témoignage',
      subject: 'gil',
      participants: [YOU_CHARACTER_ID],
      source: { eventId: event.id },
      minute: event.minute,
      importance: 2,
      visibility: 'player',
      facts: [{ key: 'statut', value: 'absent', confirmed: true }],
    });
  } else if (event.correlationId === 'ownerless:rumor') {
    setStoryFlag(state, 'OWNERLESS_RUMOR_SPREAD');
  } else if (event.correlationId === 'ownerless:council') {
    setStoryFlag(state, 'OWNERLESS_COUNCIL_CALLED');
  } else if (event.correlationId === 'ownerless:verite') {
    setStoryFlag(state, 'OWNERLESS_REVELATION_SHARED');
  }
};

let unsubscribeOwnerlessEvents: (() => void) | undefined;

export function registerOwnerlessBladeNarrative(): void {
  registerPredicate('ownerless-flag', ownerlessFlagPredicate);
  registerEffect('ownerless-discover', discoverEffect);
  registerEffect('ownerless-relation', relationEffect);
  registerEffect('ownerless-resolve', resolveEffect);
  registerNodeHandler('skill-check', ownerlessBladeSkillCheck);
  registerNodeHandler('travel', ownerlessTravelNode);
  if (!getScenario(OWNERLESS_BLADE_SCENARIO_ID)) registerScenario(ownerlessBladeScenario);
  ensureAutonomousTemplates();
  registerOwnerlessActivations();
  unsubscribeOwnerlessEvents?.();
  unsubscribeOwnerlessEvents = subscribeNarrativeEvents(ownerlessEventSubscriber);
}

