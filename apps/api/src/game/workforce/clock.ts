import { CITY_CLOCK_OPEN_MINUTE } from '../../../../../packages/domain/src/city.js';
import { newCareer, shiftAt, type Career, type Activity } from '../../../../../packages/domain/src/workforce.js';
import { tuning } from '../../../../../packages/content/src/workforce.js';
import type { Slave } from '../../../../../packages/domain/src/models.js';
import type { GameState } from '../state/types.js';
import { missionMinute } from '../missions/engine.js';
import { syncMissions } from '../missions/runtime.js';
import { pushCityLog } from '../city/state.js';
import { resolveSoulOperation } from '../soul/sanctuary.js';
import { assignWork, perform, learn } from './activities.js';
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

function settle(state: GameState) {
  const results = syncMissions(state);
  for (const result of results) {
    if (result.outcome !== 'success') continue;
    const mission = state.missions?.missions.find(m => m.id === result.missionId);
    if (mission?.kind !== 'gather') continue;
    const worker = [...state.dungeon.slaves.values()].find(s => s.characterId === result.agentId);
    if (worker?.career?.current?.activity === 'explorer') learn(state, worker, 'explorer', 1);
  }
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
    settle(state);
    let next = end;
    const soul = state.player.soul;
    for (const deadline of [soul.ritual?.due, soul.analysis?.due, soul.operation?.due]) {
      if (deadline !== undefined && deadline > base + now) next = Math.min(next, deadline - base);
    }
    for (const mission of state.missions?.missions ?? []) {
      if (!mission.result && mission.dueAt > base + now) next = Math.min(next, mission.dueAt - base);
    }
    for (const slave of state.dungeon.slaves.values()) {
      if (!slave.career && residentBlock(state, slave)) continue;
      const career = slave.career ??= newCareer();
      career.shifts = career.shifts.filter(s => s.day === undefined || s.day >= state.day);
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
      const rate = work.team?.reduce((total, member) => total + member.rate, 0) ?? work.rate;
      next = Math.min(next, now + Math.ceil(untilStop / tuning.fatiguePerHour), now + Math.ceil(work.remaining / rate));
    }
    state.city.minuteOfDay = next;
    perform(state, assignments, next - now);
    for (const slave of state.dungeon.slaves.values()) {
      const career = slave.career;
      if (career?.current?.activity === 'rest') recover(slave, career, next - now);
    }
    workforce.resolved = base + next;
    if ([soul.ritual?.due, soul.analysis?.due, soul.operation?.due].includes(base + next)) resolveSoulOperation(state);
  }
  settle(state);
}
