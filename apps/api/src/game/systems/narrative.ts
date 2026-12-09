import type { GameState } from '../state/types.js';
import { PROLOGUE_STEPS, type NarrativeStep } from '../../../../../packages/content/src/index.js';

export const PROLOGUE_COMPLETED_FLAG = 'PROLOGUE_DONE';

export const TUTORIAL_SKIPPED_FLAG = 'TUTORIAL_SKIPPED';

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
  if (stepId === 'prologue-abduction') {
    setStoryFlag(state, 'FLAG_KAEL_TAKEN');
    setStoryFlag(state, 'FLAG_NTR_UNLOCKED');
  }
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

export function narrativeStepDto(step: NarrativeStep) {
  return {
    stepId: step.id,
    speaker: step.speaker,
    text: step.text,
    choices: (step.choices ?? []).map((choice) => ({
      id: choice.id,
      label: choice.label,
      flag: choice.flag,
    })),
    skippable: true,
  };
}
