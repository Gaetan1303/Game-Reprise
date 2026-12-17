import type { DialoguePresentationDto } from '../../../../../packages/contracts/src/dialogue.js';
import type { GameState } from '../state/types.js';
import { PROLOGUE_STEPS, type NarrativeStep } from '../../../../../packages/content/src/index.js';
import { hasStarterDefenses } from '../state/rooms.js';

export const PROLOGUE_COMPLETED_FLAG = 'PROLOGUE_DONE';

export const TUTORIAL_SKIPPED_FLAG = 'TUTORIAL_SKIPPED';
export const V04_FLAG = 'PROLOGUE_V04';

export function narrativeObjectiveSatisfied(state: GameState, step: NarrativeStep): boolean {
  const rooms = state.floorRoomIds.map(id => state.dungeon.rooms.get(id));
  const trap = rooms.some(room => room?.occupants.some(item => item.kind === 'trap' && item.armed));
  if (step.objective === 'trap') return trap;
  if (step.objective === 'monster' || step.objective === 'defenses') return hasStarterDefenses(state);
  return step.objective !== 'night' && step.objective !== 'reconstruction';
}

export function hasStoryFlag(state: Pick<GameState, 'storyFlags'>, flag: string): boolean {
  return state.storyFlags[flag] === true;
}

export function setStoryFlag(state: Pick<GameState, 'storyFlags'>, flag: string, value = true): void {
  state.storyFlags[flag] = value;
}

export function setNarrativeStep(state: GameState, stepId: string): void {
  if (PROLOGUE_STEPS[stepId] === undefined) {
    throw new Error(`Unknown narrative step "${stepId}".`);
  }
  setStoryFlag(state, `SEEN_${stepId}`);
  state.narrativeStepId = stepId;
}

export function prologueNarrativeEnabled(state: GameState): boolean {
  return (
    state.setupComplete &&
    hasStoryFlag(state, 'PROLOGUE_STARTED') &&
    !hasStoryFlag(state, PROLOGUE_COMPLETED_FLAG) &&
    !hasStoryFlag(state, TUTORIAL_SKIPPED_FLAG)
  );
}

/** Re-opens the next unseen prologue beat based on the current raid state. */
export function updatePrologueNarrativeFromRaid(state: GameState): void {
  const active = state.activeRaid;
  if (!prologueNarrativeEnabled(state) || active === null || state.narrativeStepId !== null) {
    return;
  }
  const raid = active.raid;
  const v04 = hasStoryFlag(state, V04_FLAG);
  if (v04) {
    const candidates: string[] = [];
    for (const event of active.world.events) {
      if (event.type === 'TRAP_TRIGGERED' && typeof event.payload === 'object' && event.payload !== null && 'magnitude' in event.payload) {
        candidates.push(Number(event.payload.magnitude) > 0 ? 'R02' : 'R03');
      }
      if (event.type === 'SPELL_CAST') candidates.push('R06');
    }
    if (raid.inCorridor) candidates.push('R04');
    if (raid.battle) candidates.push('R05');
    if (raid.battle && raid.playerActionUsed) candidates.push('R08');
    const next = candidates.find(id => !hasStoryFlag(state, 'SEEN_' + id));
    if (next) setNarrativeStep(state, next);
    return;
  }
  const nextStep =
    raid.trapEncounter !== null
      ? 'prologue-trap'
      : raid.battle !== null
        ? 'prologue-battle'
        : raid.inCorridor
          ? 'prologue-corridor'
          : null;
  if (nextStep !== null && !hasStoryFlag(state, `SEEN_${nextStep}`)) {
    setNarrativeStep(state, nextStep);
  }
}

export function narrativeStepDto(state: GameState, step: NarrativeStep) {
  const presentation: DialoguePresentationDto = { revision: state.dungeon.version, speaker: step.speaker, text: step.text };
  return {
    ...presentation,
    stepId: step.id,

    mode: step.mode ?? (state.activeRaid ? 'contextual' : 'dialogue'),
    background: step.id.startsWith('A') ? '/images/rooms/unbuilt_room.webp' : null,
    transition: step.mode === 'cinematic' ? 'fade' : null,
    canContinue: !step.choices?.length && narrativeObjectiveSatisfied(state, step),
    objective: step.objective ? { id: step.objective, complete: narrativeObjectiveSatisfied(state, step) } : null,
    choices: (step.choices ?? []).map((choice) => ({
      id: choice.id,
      label: choice.label,
      seen: hasStoryFlag(state, choice.flag),
    })),
    skippable: (step.mode === undefined ? state.activeRaid === null : state.onboardingStage === 'learning' || step.id === 'Q02') || /^I\d\d$/.test(step.id),
    skipAction: /^I\d\d$/.test(step.id) ? 'skip-intro' : 'skip-tutorial',
  };
}
