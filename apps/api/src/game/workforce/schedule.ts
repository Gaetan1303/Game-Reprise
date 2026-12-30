import { queueCraft } from './craft.js';
import { reserve, orderCommand } from './orders.js';
import type { GameState } from '../state/types.js';
import { CITY_CLOCK_OPEN_MINUTE, CITY_CLOCK_CLOSE_MINUTE } from '../../../../../packages/domain/src/city.js';
import { newCareer, professions, validateShift, type Shift, type Profession } from '../../../../../packages/domain/src/workforce.js';
import { tuning } from '../../../../../packages/content/src/workforce.js';
import { missionMinute } from '../missions/engine.js';
import { consumeDayMinutes, pushCityLog } from '../city/state.js';
import { residentBlock } from './residents.js';

export function enableWorkforce(state: GameState) {
  if (state.dungeon.workforce) throw new Error('Intendance déjà active.');
  state.dungeon.workforce = { version: 1, budget: 0, produced: 0, priorities: {}, orders: [], resolved: missionMinute(state.day, state.city.minuteOfDay) };
  pushCityLog(state.city, state.day, 'workforce', 'Intendance activée.', state.nextId);
}

export function scheduleCommand(state: GameState, payload: Readonly<Record<string, unknown>>, action: string) {
  if (state.surface.position !== 'helliyard' || state.surface.travel || state.city.pendingEvent || state.activeRaid) {
    throw new Error('Intendance disponible à Helliyard hors rencontre.');
  }
  if (payload.version !== state.dungeon.version) throw new Error('Actualisez l’intendance.');
  if (action === 'workforce-enable') return enableWorkforce(state);
  if (!state.dungeon.workforce) throw new Error('Activez l’intendance.');
  if (action === 'workforce-wait') {
    if (state.city.minuteOfDay >= CITY_CLOCK_CLOSE_MINUTE) throw new Error('La journée est terminée.');
    consumeDayMinutes(state, Math.min(60, CITY_CLOCK_CLOSE_MINUTE - state.city.minuteOfDay));
    return;
  }
  if (action === 'workforce-craft') return queueCraft(state, payload, reserve);
  if (action === 'workforce-order') return orderCommand(state, payload);
  if (action === 'workforce-policy') {
    const { job, priority, budget } = payload;
    if (budget !== undefined) {
      if (typeof budget !== 'number' || !Number.isSafeInteger(budget) || budget < 0 || BigInt(budget) > state.dungeon.gold) {
        throw new Error('Budget invalide.');
      }
      state.dungeon.workforce.budget = budget;
    }
    if (job !== undefined) {
      if (!professions.includes(job as Profession) || typeof priority !== 'number' ||
          !Number.isInteger(priority) || priority < 0 || priority > 9) throw new Error('Priorité invalide.');
      state.dungeon.workforce.priorities[job as Profession] = priority;
    }
    return;
  }
  const slave = state.dungeon.slaves.get(String(payload.slaveId));
  if (!slave) throw new Error('Résident inconnu.');
  const reason = residentBlock(state, slave);
  if (reason && reason !== 'En mission') throw new Error(reason);
  const career = slave.career ??= newCareer();
  if (action === 'workforce-point') {
    const job = payload.job as Profession;
    const skill = professions.includes(job) && career.skills[job];
    if (!skill || !skill.points) throw new Error('Point de maîtrise indisponible.');
    skill.points--;
    skill.spent++;
    return;
  }
  if (!Array.isArray(payload.shifts) || payload.shifts.length > tuning.maxShifts) throw new Error('Planning invalide.');
  const shifts = payload.shifts.map((raw: Shift) => {
    if (!raw || typeof raw !== 'object') throw new Error('Planning invalide.');
    const { start, end, priority, activity, day, subject } = raw;
    const shift = { start, end, priority, activity, day, subject };
    validateShift(shift, CITY_CLOCK_OPEN_MINUTE, CITY_CLOCK_CLOSE_MINUTE);
    if (day !== undefined && day < state.day) throw new Error('Plage passée.');
    return shift;
  });
  career.shifts = shifts;
  delete career.current;
}
