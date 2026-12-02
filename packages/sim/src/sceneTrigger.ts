import type { SceneRule } from '../../content/src/scenes.js';
import type { Rng } from '../../domain/src/ports.js';
import type { World } from './world.js';

export interface TriggerState {
  once: Set<string>;
  cooldownUntil: Map<string, number>;
}

export interface TriggerContext {
  hook: SceneRule['hook'];
  subjectId: string;
  subjectImage?: string;
  subjectTags: readonly string[];
  roomId: string;
  roomTags: readonly string[];
  tick: number;
  state: TriggerState;
}

export function tryTrigger(
  world: World,
  context: TriggerContext,
  rng: Rng,
  rules: readonly SceneRule[],
): SceneRule | null {
  if (world.blocked !== null) {
    return null;
  }

  const subjectTags = new Set(context.subjectTags);
  const roomTags = new Set(context.roomTags);
  const candidates = rules
    .filter(
      (rule) =>
        rule.hook === context.hook &&
        (!rule.once || !context.state.once.has(rule.id)) &&
        (context.state.cooldownUntil.get(`${context.subjectId}:${rule.id}`) ?? 0) <=
          context.tick &&
        rule.subjectTags.every((tag) => subjectTags.has(tag)) &&
        rule.roomTags.every((tag) => roomTags.has(tag)),
    )
    .slice()
    .sort((left, right) => right.priority - left.priority || left.id.localeCompare(right.id));

  for (const rule of candidates) {
    const roll = rng.next();
    if (!Number.isFinite(roll) || roll < 0 || roll >= 1) {
      throw new RangeError('Rng.next() must return a value in [0, 1)');
    }
    if (roll >= rule.chance) {
      continue;
    }

    context.state.once.add(rule.id);
    context.state.cooldownUntil.set(
      `${context.subjectId}:${rule.id}`,
      context.tick + rule.cooldownTicks,
    );
    world.dispatch({
      type: 'EMIT_EVENT',
      eventType: 'SCENE_START',
      payload: {
        ruleId: rule.id,
        subjectId: context.subjectId,
        roomId: context.roomId,
        image: rule.image,
        ...(rule.title === undefined ? {} : { title: rule.title }),
        ...(rule.description === undefined ? {} : { description: rule.description }),
        ...(context.subjectImage === undefined ? {} : { raiderImage: context.subjectImage }),
      },
    });
    if (rule.policy === 'soft_pause') {
      world.dispatch({
        type: 'SET_BLOCKED',
        blocked: { policy: 'soft_pause', reason: 'scene', sourceId: rule.id },
      });
    }
    return rule;
  }
  return null;
}
