import type { Slave } from '../../../../../packages/domain/src/models.js';
import { grantMastery, shiftAt, type Profession, type Shift } from '../../../../../packages/domain/src/workforce.js';
import { occupations, ranks, tuning } from '../../../../../packages/content/src/workforce.js';
import type { GameState } from '../state/types.js';
import { availableOrders, constructionCapacity, orderWork, startOrder } from './orders.js';
import { addMaterials, reservedRaw, spendMaterials, buildingLevel, dungeonMaterials, materialsCap } from '../systems/materials.js';
import { pushCityLog } from '../city/state.js';
import { urbanDutyAllowed } from '../urban/registry.js';
import { slaveMaxHp } from '../systems/allies.js';
import { missionCommand } from '../missions/commands.js';
import { eligibleMissionAgents } from '../missions/runtime.js';
import { MISSION_BASE_CAPACITY, MISSION_ECONOMY } from '../missions/economy.js';
import { LOCAL_MISSIONS } from '../missions/engine.js';
import { aptitude } from './residents.js';

export interface Work {
  job: Profession;
  target: string;
  priority: number;
  rate: number;
  remaining: number;
  advance: (units: number) => boolean;
  team?: Work[];
}

export function learn(state: GameState, slave: Slave, job: Profession, xp: number) {
  const earned = grantMastery(slave.career!, job, xp, ranks.map(r => r.xp));
  if (earned) pushCityLog(state.city, state.day, 'workforce',
    slave.name + ' · ' + occupations[job].name + ' · ' + aptitude(slave, job).rank, state.nextId);
}

function expedition(state: GameState, slave: Slave, shift: Shift) {
  const workforce = state.dungeon.workforce!;
  const cost = MISSION_ECONOMY.gather.cost;
  if (shift.end - state.city.minuteOfDay < LOCAL_MISSIONS.gather.minutes ||
      workforce.budget < cost || state.dungeon.gold < BigInt(cost) ||
      (state.missions?.missions.filter(m => !m.result).length ?? 0) >= MISSION_BASE_CAPACITY ||
      state.surface.position !== 'helliyard' || state.surface.travel || !slave.characterId ||
      !eligibleMissionAgents(state).has(slave.characterId)) return false;
  missionCommand(state, 'mission-start', { version: state.dungeon.version, agentId: slave.characterId, kind: 'gather' });
  workforce.budget -= cost;
  slave.career!.current = { activity: 'explorer', reason: 'Expédition de collecte' };
  return true;
}

export function collectionPosts(state: GameState) {
  return 1 + buildingLevel(state, 'quarry') + buildingLevel(state, 'workshop');
}

function localWork(state: GameState, slave: Slave, job: Profession, target: string, priority: number,
  complete: () => void, quality = 0): Work {
  const career = slave.career!;
  const rate = aptitude(slave, job).rate + quality;
  return {
    job, target, priority, rate, remaining: tuning.workUnit - (career.progress[job] ?? 0),
    advance(units) {
      const total = (career.progress[job] ?? 0) + units;
      career.progress[job] = total % tuning.workUnit;
      if (total < tuning.workUnit) return false;
      complete();
      return true;
    },
  };
}

function training(state: GameState, slave: Slave, subject: Profession, workers: Slave[]) {
  return localWork(state, slave, 'trainer', subject, 0, () => {
    const mentor = workers.find(other => other !== slave && other.career?.current?.activity === subject &&
      aptitude(other, subject).xp >= ranks[3]!.xp);
    learn(state, slave, subject, tuning.trainingXp + (mentor ? tuning.mentorXp : 0));
    pushCityLog(state.city, state.day, 'workforce', slave.name + ' · formation en ' + occupations[subject].name, state.nextId);
  });
}

function care(state: GameState, worker: Slave, patient: Slave) {
  return localWork(state, worker, 'healer', patient.id, tuning.urgentPriority, () => {
    patient.raidHp = Math.min(patient.raidMaxHp ?? slaveMaxHp(patient), patient.raidHp! + tuning.careHp);
    pushCityLog(state.city, state.day, 'workforce', patient.name + ' · soins reçus', state.nextId);
  });
}

export function assignWork(state: GameState, workers: Slave[]) {
  const assignments = new Map<Slave, Work>();
  const priority = state.dungeon.workforce!.priorities;
  const support = workers.filter(s => s.career?.current?.activity === 'rest' && s.fatigue > 0)
    .sort((a, b) => b.fatigue - a.fatigue || a.id.localeCompare(b.id));
  let guards = 1 + buildingLevel(state, 'guard-post');
  let steward = true;
  const shift = (s: Slave) => shiftAt(s.career!.shifts, state.day, state.city.minuteOfDay);
  const orders = availableOrders(state);
  const crews = new Map<string, Work[]>();
  let maintenance = Math.min(Number(state.dungeon.gold / BigInt(tuning.maintenanceGold)), Math.floor(dungeonMaterials(state) / tuning.maintenanceMaterials));
  let construction = constructionCapacity(state);
  let workshop = buildingLevel(state, 'workshop');
  const traps = [...state.dungeon.rooms.values()].flatMap(r => r.occupants)
    .filter(o => o.kind === 'trap' && o.armed && o.lastTriggeredRaiderId !== null);
  const coreRepair = state.dungeon.workforce?.orders.some(order => order.kind === 'core-repair' &&
    order.status !== 'done' && order.status !== 'cancelled');
  const free = workers.filter(s => s.career && s.career.current?.activity !== 'rest' && s.career?.current?.activity !== 'personal' &&
    s.career?.current?.activity !== 'travel');
  const injured = free.filter(s => s.raidHp !== undefined && s.raidHp < (s.raidMaxHp ?? slaveMaxHp(s)));
  const quality = buildingLevel(state, 'quarry') * tuning.infrastructurePercent;
  let posts = Math.min(collectionPosts(state), materialsCap(state) - dungeonMaterials(state) - reservedRaw(state));
  const score = (s: Slave) => {
    const requested = shift(s);
    const job = requested?.activity ?? 'auto';
    const skill = job === 'auto' ? orders[0]?.job ?? 'collector' : job;
    return (requested?.priority ?? 0) * 1000 + (skill === 'rest' || skill === 'personal' || skill === 'travel' ? 0 : aptitude(s, skill).rate);
  };
  free.sort((a, b) => score(b) - score(a) || a.id.localeCompare(b.id));
  for (const slave of free) {
    const requested = shift(slave);
    const activity = slave.task === 'repair-traps' ? 'technician' : requested?.activity ?? 'auto';
    if (slave.task === 'repair-traps' && !coreRepair && (!traps.length || maintenance === 0)) {
      slave.career!.current = { activity: 'rest', reason: 'Aucun piège à entretenir' };
      continue;
    }
    if (activity === 'explorer' && requested && slave.raidHp !== 0 && expedition(state, slave, requested)) continue;
    const options: Work[] = [];
    const canStaff = (order: typeof orders[number]) => {
      if (order.kind === 'craft') return workshop > 0;
      const crew = crews.get(order.id);
      return crew ? crew.length < 1 + buildingLevel(state, 'workshop') : construction > 0;
    };
    const order = orders.find(o => o.job === activity && canStaff(o)) ??
      orders.find(o => !crews.has(o.id) && canStaff(o)) ?? orders.find(canStaff);
    if (order && slave.raidHp !== 0) options.push(orderWork(state, slave, order));
    const trap = traps[0];
    if (trap?.kind === 'trap' && slave.raidHp !== 0 &&
        maintenance > 0) {
      options.push(localWork(state, slave, 'technician', trap.id, priority.technician ?? tuning.orderPriority, () => {
        spendMaterials(state, tuning.maintenanceMaterials);
        state.services.ledger.apply(state.dungeon, -BigInt(tuning.maintenanceGold), 'maintenance:' + trap.id);
        trap.lastTriggeredRaiderId = null;
        trap.cooldownUntilTick = 0;
        pushCityLog(state.city, state.day, 'workforce', 'Entretien · ' + trap.trapId, state.nextId);
      }));
    }
    if (activity === 'guard' && guards > 0 && slave.raidHp !== 0 && urbanDutyAllowed(state, slave.characterId, 'defense')) {
      options.push(localWork(state, slave, 'guard', 'defense', 0, () => {
        slave.career!.guardDay = state.day;
      }));
    }
    const beneficiary = support[0];
    if (activity === 'service' && beneficiary && slave.raidHp !== 0) {
      options.push(localWork(state, slave, 'service', beneficiary.id, 0, () => {
        beneficiary.fatigue = Math.max(0, beneficiary.fatigue - tuning.serviceRecovery);
      }));
    }
    if (activity === 'steward' && steward && orders.length && slave.raidHp !== 0) {
      options.push(localWork(state, slave, 'steward', 'intendance', 0, () => {
        slave.career!.assignmentDay = state.day;
      }));
    }
    const patient = injured[0];
    if (patient && slave.raidHp !== 0) options.push(care(state, slave, patient));
    if (activity === 'trainer' && slave.raidHp !== 0) options.push(training(state, slave, requested?.subject ?? 'collector', workers));
    if (posts > 0 && slave.raidHp !== 0) {
      options.push(localWork(state, slave, 'collector', 'stock', priority.collector ?? 0, () => {
        if (addMaterials(state, 1)) state.dungeon.workforce!.produced++;
      }, quality));
    }
    const selected = options.find(o => o.job === activity) ?? options.sort((a, b) => b.priority - a.priority)[0];
    if (!selected) {
      slave.career!.current = { activity: 'rest', reason: 'Aucun poste compatible' };
      continue;
    }
    if (order && selected.target === order.id) {
      startOrder(state, order);
      if (order.kind === 'craft') {
        workshop--;
        orders.splice(orders.indexOf(order), 1);
      } else {
        const crew = crews.get(order.id) ?? [];
        if (!crew.length) construction--;
        crew.push(selected);
        crews.set(order.id, crew);
        selected.team = crew;
      }
    }
    if (selected.job === 'technician') {
      traps.shift();
      maintenance--;
    }
    if (selected.job === 'guard') guards--;
    if (selected.job === 'service') support.shift();
    if (selected.job === 'steward') steward = false;
    if (selected.job === 'collector') posts--;
    if (selected.job === 'healer') injured.shift();
    slave.career!.current = {
      activity: selected.job, target: selected.target,
      reason: activity === selected.job ? 'Planning' : activity === 'auto' ? 'Priorité du domaine' : 'Poste de remplacement',
    };
    assignments.set(slave, selected);
  }
  return assignments;
}

export function perform(state: GameState, assignments: Map<Slave, Work>, minutes: number) {
  let produced = 0;
  for (const [slave, work] of assignments) {
    const career = slave.career!;
    const fatigue = career.fatigueUnits + minutes * tuning.fatiguePerHour;
    slave.fatigue += Math.floor(fatigue / 60);
    career.fatigueUnits = fatigue % 60;
    if (work.team && work.team[0] !== work) continue;
    const rate = work.team?.reduce((total, member) => total + member.rate, 0) ?? work.rate;
    if (!work.advance(minutes * rate)) continue;
    if (work.team) {
      for (const [member, task] of assignments) {
        if (member !== slave && task.team === work.team) learn(state, member, work.job, 1);
      }
    }
    learn(state, slave, work.job, 1);
    if (work.job === 'collector') produced++;
  }
  if (produced) pushCityLog(state.city, state.day, 'workforce', 'Collecte · +' + produced + ' matériaux', state.nextId);
}
