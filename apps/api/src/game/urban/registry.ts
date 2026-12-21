import type { GameState } from '../state/types.js';
import type { Slave } from '../../../../../packages/domain/src/models.js';
import { SIN_IDS, SIN_LABELS, type SinId } from '../../../../../packages/content/src/sins.js';
import { npcDefinitionById } from '../../../../../packages/content/src/npcs.js';
import { NTR_TUNING } from '../../../../../packages/lust/src/bond.js';
import { ensureNpcSnapshot } from '../npc/chain.js';
import { npcPortrait } from '../npc/assets.js';
import { getAvailableSlaveRoom } from '../state/rooms.js';
import { runInTransaction } from '../state/rollback.js';
import { slaveMaxHp } from '../systems/allies.js';
import { missionMinute } from '../missions/engine.js';
import { pushCityLog } from '../city/state.js';
import type { UrbanBattle } from './combat.js';

const activities: Record<SinId, string> = {
  pride: 'Représentation', greed: 'Logistique', lust: 'Rencontres sociales', envy: 'Renseignement',
  gluttony: 'Approvisionnement', wrath: 'Entraînement', sloth: 'Organisation',
};
const roles = { combat: 'Combat', company: 'Compagnie', sin: 'Péché' };
type Role = keyof typeof roles;
const specialties = {
  combat: ['Escorte', 'Défense'],
  company: ['Repos', 'Soutien'],
  sin: ['Activités', 'Missions'],
};
const choices = { execute: 'Éliminer', capture: 'Capturer', recruit: 'Accepter le recrutement', decline: 'Décliner' };
type Choice = keyof typeof choices;
interface Resolution {
  battleId: string;
  personId: string;
  receiptId: string;
  choice: Choice;
  day: number;
  transfer: 'waiting' | 'housed' | null;
}
interface Contract {
  id: string;
  personId: string;
  revision: number;
  primary: Role;
  secondary: Role[];
  degree: number;
  specialty: string;
  active: boolean;
  sin: SinId | null;
  secondarySin: SinId | null;
  since: number;
  history: string[];
}
interface Credit {
  id: string;
  day: number;
  personId: string;
  source: 'mission' | 'activity';
  sin: SinId;
  amount: number;
}
export interface UrbanRegistry {
  version: 1;
  resolutions: Resolution[];
  contracts: Contract[];
  credits: Credit[];
}

function registry(state: GameState) {
  return state.urbanRegistry ??= { version: 1, resolutions: [], contracts: [], credits: [] } as UrbanRegistry;
}

export function outcomeOf(battle: UrbanBattle) {
  if (battle.result !== 'victory') return battle.result;
  return battle.battle.outcome?.type === 'raider-down' ? 'hp-victory' :
    battle.battle.outcome?.type === 'raider-captured' ? 'lust-victory' : null;
}

function allowed(battle: UrbanBattle): Choice[] {
  if (!battle.npcId || battle.phase !== 'awaiting-resolution') return [];
  return battle.detail === 'hp-victory' ? ['execute', 'capture'] : ['recruit', 'decline'];
}

export function resolutionActions(battle: UrbanBattle) {
  return allowed(battle).map(choice => ({
    id: 'urban-resolve', enabled: true, label: choices[choice],
    payload: { battleId: battle.id, revision: 1, choice },
  }));
}

function place(state: GameState, event: Resolution) {
  const room = getAvailableSlaveRoom(state);
  if (!room || event.transfer !== 'waiting') return;
  const person = state.dungeon.characters.get(event.personId)!;
  const npc = npcDefinitionById(person.originNpcId!)!;
  let resident = [...state.dungeon.slaves.values()].find(s => s.characterId === person.id);
  if (!resident) {
    resident = {
      id: state.nextId(), dungeonId: state.dungeon.id, characterId: person.id,
      originNpcId: npc.id, name: person.identity.name, portrait: person.identity.portrait || npcPortrait(npc.id, 'calm') || null,
      roomId: null, assignedAt: null, job: 'idle', charm: npc.cha, level: npc.rank,
      stats: { will: npc.ment, might: npc.cha }, obedience: 0, corruption: 0, fatigue: 0,
    };
    state.dungeon.slaves.set(resident.id, resident);
  }
  if (event.choice === 'capture') {
    resident.raidHp = 0;
    resident.raidMaxHp = slaveMaxHp(resident);
    resident.raidEquipped = false;
  }
  state.services.assignment.assign(state.dungeon, resident.id, room.roomId);
  person.status = event.choice === 'capture' ? 'detained' : 'resident';
  event.transfer = 'housed';
  const history = person.history.find(entry => entry.id === event.receiptId);
  if (history) history.description = choices[event.choice] + ' · ' + person.identity.name + ' · Helliyard';
}

export function settleTransfers(state: GameState) {
  for (const event of state.urbanRegistry?.resolutions ?? []) {
    if (event.transfer === 'waiting') place(state, event);
  }
}

export function resolveUrban(state: GameState, payload: Readonly<Record<string, unknown>>) {
  return runInTransaction(state, () => {
    const battle = state.urbanBattle;
    const choice = payload.choice as Choice;
    if (['targetId', 'characterId', 'victoryKind', 'xp', 'power', 'status'].some(key => Object.hasOwn(payload, key)))
      throw new Error('Données de résolution invalides.');
    if (!battle?.npcId || battle.id !== payload.battleId || payload.revision !== 1 ||
        !allowed(battle).includes(choice) || payload.personId !== undefined || payload.npcId !== undefined ||
        outcomeOf(battle) !== battle.detail) throw new Error('Résolution obsolète ou invalide.');
    const person = state.dungeon.characters.get('npc-' + battle.npcId);
    const data = registry(state);
    if (!person || person.originNpcId !== battle.npcId || data.resolutions.some(e => e.battleId === battle.id))
      throw new Error('Identité ou reçu invalide.');
    const event: Resolution = { battleId: battle.id, receiptId: state.nextId(), personId: person.id, day: state.day,
      choice, transfer: choice === 'capture' || choice === 'recruit' ? 'waiting' : null };
    data.resolutions.push(event);
    if (choice === 'execute') {
      person.status = 'dead';
      const snapshot = ensureNpcSnapshot(state);
      state.npcs = { ...snapshot, deadIds: [...new Set([...snapshot.deadIds, battle.npcId])] };
      state.dungeon.reputation = Math.max(0, state.dungeon.reputation - NTR_TUNING.break.killReputationPenalty);
    } else if (event.transfer) {
      person.status = choice === 'capture' ? 'captured' : 'recruited';
      settleTransfers(state);
    }
    const destination = event.transfer === 'waiting' ? ' · transfert en attente' : event.transfer ? ' · Helliyard' : '';
    const description = choices[choice] + ' · ' + person.identity.name + destination;
    person.history.push({ id: event.receiptId, day: state.day, description,
      type: choice === 'execute' ? 'death' : choice === 'decline' ? 'other' : choice });
    battle.phase = 'resolved';
    battle.receiptId = event.receiptId;
    battle.log.push(description);
    pushCityLog(state.city, state.day, 'urban-combat', description, () => state.nextId());
    state.dungeon.version++;
  });
}

function residentFor(state: GameState, id: string) {
  return [...state.dungeon.slaves.values()].find(s => s.characterId === id);
}

function busy(state: GameState, id: string) {
  return state.missions?.missions.some(m => !m.result && (m.agentIds ?? [m.agentId]).includes(id));
}

function healthy(resident: Slave | undefined) {
  return resident?.job === 'idle' && (resident.raidHp ?? 1) > 0;
}

function hasRole(contract: Contract, role: Role) {
  return contract.primary === role || contract.secondary.includes(role);
}

export function urbanDutyAllowed(state: Pick<GameState, 'urbanRegistry'>, id: string | undefined, duty: 'escort' | 'defense' | 'mission') {
  if (!id || !state.urbanRegistry?.resolutions.some(e => e.personId === id && e.transfer)) return true;
  const contract = state.urbanRegistry.contracts.find(c => c.personId === id);
  if (!contract?.active) return false;
  if (duty === 'mission') return hasRole(contract, 'combat') || hasRole(contract, 'sin');
  if (!hasRole(contract, 'combat')) return false;
  return contract.primary !== 'combat' || contract.degree >= 5 ||
    contract.specialty === (duty === 'escort' ? 'Escorte' : 'Défense');
}

function options(contract?: Contract) {
  const actions: { key: string; label: string }[] = [];
  if (!contract) {
    for (const role of Object.keys(roles) as Role[]) {
      for (const spec of specialties[role]) actions.push({ key: 'sign/' + role + '/' + spec, label: roles[role] + ' · ' + spec });
    }
  } else if (contract.active) {
    if (contract.degree >= 2 && contract.secondary.length < (contract.degree >= 4 ? 2 : 1)) {
      for (const role of Object.keys(roles) as Role[]) {
        if (!hasRole(contract, role)) actions.push({ key: 'add/' + role, label: 'Secondaire · ' + roles[role] });
      }
    }
    if (hasRole(contract, 'sin') && (!contract.sin || (!contract.secondarySin && contract.degree >= 3))) {
      for (const id of SIN_IDS) if (contract.sin !== id) actions.push({
        key: 'sin/' + id, label: (contract.sin ? 'Secondaire · ' : 'Principal · ') + SIN_LABELS[id],
      });
    }
    actions.push({ key: 'end', label: 'Rompre définitivement' });
  }
  return actions;
}

export function manageContract(state: GameState, payload: Readonly<Record<string, unknown>>) {
  return runInTransaction(state, () => {
    const data = registry(state);
    const event = data.resolutions.find(e => e.receiptId === payload.receiptId && e.choice === 'recruit');
    if (!event || event.transfer !== 'housed' || state.surface.position !== 'helliyard' || state.activeRaid ||
        busy(state, event.personId) || !healthy(residentFor(state, event.personId)) ||
        state.dungeon.characters.get(event.personId)?.status !== 'resident') throw new Error('Résident indisponible.');
    const contract = data.contracts.find(c => c.personId === event.personId);
    const action = options(contract).find(a => a.key === payload.key);
    if (!action || payload.revision !== (contract?.revision ?? 0)) throw new Error('Contrat obsolète ou incompatible.');
    const [, value, specialty] = action.key.split('/');
    if (!contract) {
      data.contracts.push({ id: state.nextId(), personId: event.personId, primary: value as Role, secondary: [],
        specialty: specialty!, degree: 1, revision: 1, active: true, sin: null, secondarySin: null,
        since: state.day, history: [action.label] });
    } else {
      if (action.key === 'end') {
        contract.active = false;
        const resident = residentFor(state, event.personId)!;
        resident.raidEquipped = false;
        if (state.urbanCompanionId === resident.id) state.urbanCompanionId = null;
      }
      else if (action.key.startsWith('add/')) contract.secondary.push(value as Role);
      else if (!contract.sin) contract.sin = value as SinId;
      else contract.secondarySin = value as SinId;
      contract.since = state.day;
      contract.history.push(action.label);
      contract.revision++;
    }
    state.dungeon.version++;
  });
}

export function contractsDto(state: GameState) {
  return (state.urbanRegistry?.resolutions ?? []).filter(e => e.transfer).map(event => {
    const person = state.dungeon.characters.get(event.personId)!;
    const c = state.urbanRegistry?.contracts.find(entry => entry.personId === person.id);
    const available = person.status === 'resident' && !busy(state, person.id) && healthy(residentFor(state, person.id));
    return {
      activity: c?.active && c.sin ? activities[c.sin] : null,
      name: person.identity.name, transfer: event.transfer, available,
      role: c && roles[c.primary], secondary: c?.secondary.map(role => roles[role]),
      degree: c?.degree, specialty: c?.specialty, active: c?.active,
      sin: c?.sin && SIN_LABELS[c.sin], secondarySin: c?.secondarySin && SIN_LABELS[c.secondarySin],
      actions: available && event.choice === 'recruit' ? options(c).map(option => ({
        id: 'urban-contract', label: option.label, enabled: true,
        payload: { receiptId: event.receiptId, revision: c?.revision ?? 0, key: option.key },
      })) : [],
    };
  });
}

export function sinExperience(state: GameState) {
  return Object.fromEntries(SIN_IDS.map(id => {
    const entries = (state.urbanRegistry?.credits ?? []).filter(entry => entry.sin === id);
    const xp = entries.reduce((sum, entry) => sum + entry.amount, 0);
    const mission = entries.filter(e => e.source === 'mission').reduce((sum, e) => sum + e.amount, 0);
    return [id, { xp, mission, activity: xp - mission, mastered: xp >= 100 }];
  }));
}

function credit(state: GameState, contract: Contract, source: Credit['source'], key: string, day: number) {
  const data = registry(state);
  for (const sin of [contract.sin, contract.secondarySin]) {
    if (!sin) continue;
    const id = [source, key, contract.id, sin].join('/');
    if (data.credits.some(e => e.id === id)) continue;
    const used = data.credits.filter(e => e.day === day && e.sin === sin).reduce((sum, e) => sum + e.amount, 0);
    const base = source === 'mission' ? 4 : 2;
    const amount = Math.min(10 - used, sin === contract.sin ? base : base / 2);
    data.credits.push({ id, day, personId: contract.personId, source, sin, amount });
  }
}

export function creditMission(state: GameState, missionId: string, ids: string[], day: number) {
  for (const c of state.urbanRegistry?.contracts ?? []) {
    if (!c.active || !ids.includes(c.personId) || !healthy(residentFor(state, c.personId))) continue;
    credit(state, c, 'mission', missionId, day);
    if (c.specialty === 'Missions' && c.degree < 5 && c.since < day) {
      c.degree++;
      c.revision++;
      c.since = day;
      c.history.push('Degré ' + c.degree);
    }
  }
}

export function contractDay(state: GameState) {
  settleTransfers(state);
  for (const c of state.urbanRegistry?.contracts ?? []) {
    const resident = residentFor(state, c.personId);
    if (!c.active || c.since >= state.day || !resident || !healthy(resident) || resident.raidEquipped ||
        state.dungeon.characters.get(c.personId)?.status !== 'resident') continue;
    if (state.missions?.missions.some(m => (m.agentIds ?? [m.agentId]).includes(c.personId) &&
        (!m.result || m.dueAt >= missionMinute(state.day, 0)))) continue;
    credit(state, c, 'activity', String(state.day), state.day);
    if (hasRole(c, 'company')) {
      const beneficiary = c.specialty === 'Soutien'
        ? [...state.dungeon.slaves.values()].filter(s => !busy(state, s.characterId ?? s.id)).sort((a, b) => b.fatigue - a.fatigue)[0]
        : resident;
      if (beneficiary) beneficiary.fatigue = Math.max(0, beneficiary.fatigue - 10);
    }
    if (c.degree < 5) {
      c.degree++;
      c.revision++;
      c.history.push('Degré ' + c.degree);
    }
    c.since = state.day;
  }
}

export function restoreUrbanRegistry(raw: unknown, state: GameState): UrbanRegistry {
  if (raw === undefined) return { version: 1, contracts: [], resolutions: [], credits: [] };
  const data = raw as UrbanRegistry;
  const invalid = () => { throw new TypeError('Registre urbain invalide.'); };
  if (!data || data.version !== 1 || !Array.isArray(data.contracts) || !Array.isArray(data.resolutions) ||
      !Array.isArray(data.credits)) invalid();
  const receipts = new Set<string>();
  const battles = new Set<string>();
  const persons = new Set<string>();
  const transferred = new Set<string>();
  for (const e of data.resolutions) {
    if (!e || !state.dungeon.characters.has(e.personId) || !Object.hasOwn(choices, e.choice) ||
        typeof e.receiptId !== 'string' || typeof e.battleId !== 'string' || receipts.has(e.receiptId) ||
        battles.has(e.battleId) || !Number.isSafeInteger(e.day) || e.day < 1 ||
        (['capture', 'recruit'].includes(e.choice) ? !['waiting', 'housed'].includes(e.transfer ?? '') : e.transfer !== null)) invalid();
    const person = state.dungeon.characters.get(e.personId)!;
    if (!person.originNpcId || person.id !== 'npc-' + person.originNpcId ||
        !person.history.some(entry => entry.id === e.receiptId) ||
        (e.choice === 'execute' && person.status !== 'dead')) invalid();
    if (e.transfer) {
      const expected = e.transfer === 'waiting'
        ? e.choice === 'capture' ? 'captured' : 'recruited'
        : e.choice === 'capture' ? 'detained' : 'resident';
      if (person.status !== expected || transferred.has(person.id) ||
          (e.transfer === 'housed') !== !!residentFor(state, person.id)) invalid();
      transferred.add(person.id);
    }
    receipts.add(e.receiptId);
    battles.add(e.battleId);
  }
  for (const c of data.contracts) {
    if (!c || persons.has(c.personId) || !data.resolutions.some(e => e.personId === c.personId && e.choice === 'recruit' && e.transfer === 'housed') ||
        typeof c.id !== 'string' || receipts.has(c.id) || !Object.hasOwn(roles, c.primary) || !specialties[c.primary].includes(c.specialty) ||
        !Array.isArray(c.secondary) || c.secondary.length > (c.degree >= 4 ? 2 : c.degree >= 2 ? 1 : 0) || c.secondary.some(role => !Object.hasOwn(roles, role)) ||
        new Set([c.primary, ...c.secondary]).size !== c.secondary.length + 1 ||
        !Number.isSafeInteger(c.degree) || c.degree < 1 || c.degree > 5 || !Number.isSafeInteger(c.since) ||
        !Number.isSafeInteger(c.revision) || c.revision < 1 || typeof c.active !== 'boolean' || !Array.isArray(c.history) ||
        c.history.some(line => typeof line !== 'string') || c.history[0] !== roles[c.primary] + ' · ' + c.specialty ||
        (c.sin !== null && (!hasRole(c, 'sin') || !SIN_IDS.includes(c.sin))) ||
        (c.secondarySin !== null && (c.degree < 3 || !c.sin || c.sin === c.secondarySin || !SIN_IDS.includes(c.secondarySin)))) invalid();
    persons.add(c.personId);
    receipts.add(c.id);
  }
  const totals = new Map<string, number>();
  for (const e of data.credits) {
    if (!e || typeof e.id !== 'string' || receipts.has(e.id) || !persons.has(e.personId) ||
        !SIN_IDS.includes(e.sin) || !Number.isSafeInteger(e.amount) || e.amount < 0 ||
        !['mission', 'activity'].includes(e.source) || e.amount > (e.source === 'mission' ? 4 : 2) ||
        !Number.isSafeInteger(e.day) || e.day < 1) invalid();
    const contract = data.contracts.find(c => c.personId === e.personId)!;
    if ((contract.sin !== e.sin && contract.secondarySin !== e.sin) ||
        !e.id.startsWith(e.source + '/') || !e.id.endsWith('/' + contract.id + '/' + e.sin) ||
        (contract.secondarySin === e.sin && e.amount > (e.source === 'mission' ? 2 : 1))) invalid();
    receipts.add(e.id);
    const key = e.day + '/' + e.sin;
    const total = (totals.get(key) ?? 0) + e.amount;
    if (total > 10) invalid();
    totals.set(key, total);
  }
  return data;
}
