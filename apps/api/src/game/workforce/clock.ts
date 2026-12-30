import { CITY_CLOCK_OPEN_MINUTE } from '../../../../../packages/domain/src/city.js';
import { newCareer, shiftAt, type Career, type Activity } from '../../../../../packages/domain/src/workforce.js';
import { tuning } from '../../../../../packages/content/src/workforce.js';
import type { Slave } from '../../../../../packages/domain/src/models.js';
import type { GameState } from '../state/types.js';
import { missionMinute } from '../missions/engine.js';
import { syncMissions } from '../missions/runtime.js';
import { pushCityLog } from '../city/state.js';
import { assignWork, perform } from './activities.js';
import { residentBlock } from './residents.js';

function changeActivity(state: GameState, slave: Slave, career: Career, activity: Activity, reason: string) {
  if (career.current?.activity === activity && career.current.reason === reason) return;
  career.current = { activity, reason };
  if (career.resting && activity === 'rest') {
    pushCityLog(state.city, state.day, 'workforce', slave.name + ' prend du repos.', state.nextId);
  }
}

function plan(state: GameState, slave: Slave, career: Career) {
  const block = residentBlock(state, slave);
  if (block) return changeActivity(state, slave, career, 'personal', block);
  if (slave.fatigue >= tuning.fatigueStop) career.resting = true;
  if (slave.fatigue <= tuning.fatigueResume) career.resting = false;
  if (career.resting) return changeActivity(state, slave, career, 'rest', 'Repos automatique');
  const shift = shiftAt(career.shifts, state.day, state.city.minuteOfDay);
  changeActivity(state, slave, career, shift?.activity ?? 'auto', shift ? 'Planning' : 'Intendance');
}

function recover(slave: Slave, career: Career, minutes: number) {
  const units = career.fatigueUnits - minutes * tuning.recoveryPerHour;
  slave.fatigue = Math.max(0, slave.fatigue + Math.floor(units / 60));
  career.fatigueUnits = slave.fatigue ? ((units % 60) + 60) % 60 : 0;
}

/** Résout seulement le temps déjà avancé par le jeu, avec les échéances en minutes absolues. */
export function syncWorkforce(state: GameState) {
  const workforce = state.dungeon.workforce;
  if (!workforce || state.activeRaid) return;
  const end = state.city.minuteOfDay;
  const base = missionMinute(state.day, 0);
  const start = Math.max(CITY_CLOCK_OPEN_MINUTE, workforce.resolved - base);
  if (start >= end) return;
  state.city.minuteOfDay = start;
  while (state.city.minuteOfDay < end) {
    const now = state.city.minuteOfDay;
    syncMissions(state);
    let next = end;
    for (const mission of state.missions?.missions ?? []) {
      if (!mission.result && mission.dueAt > base + now) next = Math.min(next, mission.dueAt - base);
    }
    for (const slave of state.dungeon.slaves.values()) {
      if (!slave.career && residentBlock(state, slave)) continue;
      const career = slave.career ??= newCareer();
      plan(state, slave, career);
      for (const shift of career.shifts) {
        if (shift.day !== undefined && shift.day !== state.day) continue;
        if (shift.start > now) next = Math.min(next, shift.start);
        if (shift.end > now) next = Math.min(next, shift.end);
      }
      if (career.resting && career.current?.activity === 'rest') {
        const untilResume = (slave.fatigue - tuning.fatigueResume - 1) * 60 + career.fatigueUnits + 1;
        next = Math.min(next, now + Math.ceil(untilResume / tuning.recoveryPerHour));
      }
    }
    const assignments = assignWork(state, [...state.dungeon.slaves.values()]);
    for (const [slave, work] of assignments) {
      const untilStop = (tuning.fatigueStop - slave.fatigue) * 60 - slave.career!.fatigueUnits;
      next = Math.min(next, now + Math.ceil(untilStop / tuning.fatiguePerHour), now + Math.ceil(work.remaining / work.rate));
    }
    state.city.minuteOfDay = next;
    perform(state, assignments, next - now);
    for (const slave of state.dungeon.slaves.values()) {
      const career = slave.career;
      if (career?.current?.activity === 'rest') recover(slave, career, next - now);
    }
    workforce.resolved = base + next;
  }
  syncMissions(state);
}
