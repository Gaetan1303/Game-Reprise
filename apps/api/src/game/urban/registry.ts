import type { GameState } from '../state/types.js';
import type { Slave } from '../../../../../packages/domain/src/models.js';
import { SIN_IDS, SIN_LABELS, type SinId } from '../../../../../packages/content/src/sins.js';
import { npcDefinitionById, type NpcDefinition } from '../../../../../packages/content/src/npcs.js';
import { NTR_TUNING } from '../../../../../packages/lust/src/bond.js';
import { ensureNpcSnapshot } from '../npc/chain.js';
import { npcPortrait } from '../npc/assets.js';
import { getAvailableSlaveRoom } from '../state/rooms.js';
import { runInTransaction } from '../state/rollback.js';
import { slaveMaxHp } from '../systems/allies.js';
import { missionMinute } from '../missions/engine.js';
import { pushCityLog } from '../city/state.js';
import type { UrbanBattle } from './combat.js';
import { ACT_LABELS, type ActTag } from '../../../../../packages/lust/src/domination.js';
import { npcActImage, npcActScenes } from '../npc/assets.js';
import {
  isTsunadeMarraineArcActive,
  isTsunadeMarraineQuestBattleReady,
  noteTsunadeMarraineBattleOutcome,
  reconcileTsunadeMarrainePresence,
  settleTsunadeMarraineBattle,
} from '../quests/tsunadeDebtBattle.js';

const activities: Record<SinId, string> = {
  pride: 'Représentation', greed: 'Logistique', lust: 'Rencontres sociales', envy: 'Renseignement',
  gluttony: 'Approvisionnement', wrath: 'Entraînement', sloth: 'Organisation',
};
export const roles = { combat: 'Combat', company: 'Compagnie', sin: 'Péché' } as const;
export type Role = keyof typeof roles;
export const specialties: Record<Role, readonly string[]> = {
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

function allowed(state: GameState, battle: UrbanBattle): Choice[] {
  if (!battle.npcId || battle.phase !== 'awaiting-resolution') return [];
  if (battle.npcId === 'marraine' && battle.cause === 'quest') {
    if (!isTsunadeMarraineQuestBattleReady(state)) return [];
    return battle.detail === 'hp-victory' ? ['execute', 'decline'] : ['decline'];
  }
  if (battle.npcId === 'marraine' && isTsunadeMarraineArcActive(state)) {
    return battle.detail === 'hp-victory' ? ['execute', 'decline'] : ['decline'];
  }
  return battle.detail === 'hp-victory' ? ['execute', 'capture'] : ['recruit', 'decline'];
}

export function resolutionActions(state: GameState, battle: UrbanBattle) {
  return allowed(state, battle).map(choice => ({
    id: 'urban-resolve', enabled: true, label: choices[choice],
    payload: { battleId: battle.id, revision: 1, choice },
  }));
}

function npcStats(npc: NpcDefinition) {
  return { might: npc.cha, agility: npc.rank + 3, wits: npc.ment, will: npc.ment,
    charm: npc.cha, presence: npc.rank + 3 };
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
      stats: npcStats(npc), obedience: 0, corruption: 0, fatigue: 0,
    };
    state.dungeon.slaves.set(resident.id, resident);
  }
  if (event.choice === 'capture') {
    resident.stats = { ...npcStats(npc), ...resident.stats };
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

/** Un pacte conclu donne accès aux actes LUST même avant l'attribution d'une chambre. */
export function isPactBoundResident(state: GameState, slave: { bond?: string; characterId?: string }): boolean {
  if (slave.bond === 'pact') return true;
  return !!slave.characterId && !!state.urbanRegistry?.resolutions.some(event =>
    event.personId === slave.characterId && event.choice === 'recruit' && event.transfer === 'housed' &&
    state.urbanRegistry?.contracts.some(contract => contract.personId === event.personId));
}

export function resolveUrban(state: GameState, payload: Readonly<Record<string, unknown>>) {
  return runInTransaction(state, () => {
    const battle = state.urbanBattle;
    const choice = payload.choice as Choice;
    if (['targetId', 'characterId', 'victoryKind', 'xp', 'power', 'status'].some(key => Object.hasOwn(payload, key)))
      throw new Error('Données de résolution invalides.');
    if (!battle?.npcId || battle.id !== payload.battleId || payload.revision !== 1 ||
        !allowed(state, battle).includes(choice) || payload.personId !== undefined || payload.npcId !== undefined ||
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
    if (battle.npcId === 'marraine' && isTsunadeMarraineArcActive(state)) {
      if (battle.cause === 'quest') settleTsunadeMarraineBattle(state, choice === 'execute' ? 'execute' : 'decline');
      else if (choice === 'execute') reconcileTsunadeMarrainePresence(state);
      else noteTsunadeMarraineBattleOutcome(state, 'victory-declined');
    }
    pushCityLog(state.city, state.day, 'urban-combat', description, () => state.nextId());
    state.dungeon.version++;
  });
}

/**
 * Parcours de recrutement par pacte (victoire LUST contre un PNJ).
 * Le combat reste en `awaiting-resolution` pendant tout le parcours ; la
 * conclusion est transactionnelle et produit une résidente liée par pacte
 * (contrat urbain + profil de raider), sans passer par le transfert d'esclave.
 */
export interface PactFlow {
  step: 'contract' | 'scene' | 'confirm';
  /** Révision du parcours, incrémentée à chaque transition (anti-rejeu obsolète). */
  revision: number;
  primary: Role | null;
  specialty: string | null;
  sceneId: string | null;
  sceneKind: 'symbolic' | 'intimate' | null;
  consent: boolean;
}

/** Scènes de scellement : une scène symbolique toujours disponible, des scènes
 * intimes du catalogue LUST du PNJ vaincu. */
export const PACT_SCENES: readonly { id: string; kind: 'symbolic' | 'intimate'; title: string }[] = [
  { id: 'pact-serment', kind: 'symbolic', title: 'Serment symbolique · lien scellé sans engagement intime' },
  { id: 'pact-velours', kind: 'intimate', title: 'Voile de velours · scène intime' },
];

type PactScene = (typeof PACT_SCENES)[number] | { id: string; kind: 'intimate'; title: string; act: ActTag; image: string };

function pactScenesFor(npcId: string): readonly PactScene[] {
  return [...PACT_SCENES.map(scene => scene.id === 'pact-velours'
    ? { ...scene, image: npcActImage(npcId, 'kiss') } : scene), ...npcActScenes(npcId).map(({ act, url }) => ({
    id: `lust:${act}`,
    kind: 'intimate' as const,
    title: `LUST · ${ACT_LABELS[act as ActTag] ?? act}`,
    act: act as ActTag,
    image: url,
  }))];
}

function pactBattle(state: GameState): UrbanBattle {
  const battle = state.urbanBattle;
  if (!battle?.npcId || battle.phase !== 'awaiting-resolution' || battle.detail !== 'lust-victory' || outcomeOf(battle) !== 'lust-victory') {
    throw new Error('Aucun parcours de pacte disponible.');
  }
  return battle;
}

function pactFlowOf(battle: UrbanBattle, step: PactFlow['step']): PactFlow {
  const flow = battle.pact;
  if (!flow || flow.step !== step) throw new Error('Étape du parcours de pacte inactive.');
  return flow;
}

/** Vérifie battleId + étape + révision avant toute transition du parcours. */
function requirePactTransition(battle: UrbanBattle, payload: Readonly<Record<string, unknown>>, step: PactFlow['step']): PactFlow {
  if (battle.id !== payload.battleId) throw new Error('Combat obsolète.');
  const flow = pactFlowOf(battle, step);
  if (payload.revision !== flow.revision) throw new Error('Parcours de pacte obsolète : actualisez.');
  return flow;
}

export function startPact(state: GameState): void {
  return runInTransaction(state, () => {
    const battle = pactBattle(state);
    if (battle.pact) throw new Error('Un parcours de pacte est déjà en cours.');
    battle.pact = { step: 'contract', revision: 1, primary: null, specialty: null, sceneId: null, sceneKind: null, consent: false };
  });
}

export function setPactContract(state: GameState, payload: Readonly<Record<string, unknown>>): void {
  return runInTransaction(state, () => {
    const battle = pactBattle(state);
    const flow = requirePactTransition(battle, payload, 'contract');
    const primary = payload.primary as Role;
    const specialty = payload.specialty as string;
    if (!Object.hasOwn(roles, primary) || !specialties[primary].includes(specialty)) {
      throw new Error('Contrat principal ou spécialité invalide.');
    }
    flow.primary = primary;
    flow.specialty = specialty;
    flow.step = 'scene';
    flow.revision += 1;
  });
}

export function setPactScene(state: GameState, payload: Readonly<Record<string, unknown>>) {
  return runInTransaction(state, () => {
    const battle = pactBattle(state);
    const flow = requirePactTransition(battle, payload, 'scene');
    const npcId = battle.npcId;
    if (!npcId) throw new Error('PNJ du pacte introuvable.');
    const scene = pactScenesFor(npcId).find(entry => entry.id === payload.sceneId);
    if (!scene) throw new Error('Scène de scellement inconnue.');
    flow.sceneId = scene.id;
    flow.sceneKind = scene.kind;
    flow.consent = scene.kind === 'intimate';
    flow.step = 'confirm';
    flow.revision += 1;
    return 'image' in scene ? { image: scene.image, label: scene.title, animation: 'lust' as const } : null;
  });
}

export function cancelPact(state: GameState, payload: Readonly<Record<string, unknown>>): void {
  return runInTransaction(state, () => {
    const battle = pactBattle(state);
    const flow = battle.pact;
    if (!flow) throw new Error('Aucun parcours de pacte en cours.');
    if (battle.id !== payload.battleId) throw new Error('Combat obsolète.');
    if (payload.revision !== flow.revision) throw new Error('Parcours de pacte obsolète : actualisez.');
    // Annulation d'étape : retour à la proposition, sans résoudre le combat.
    // Le « Refuser » (decline) reste une issue distincte, proposée à la proposition.
    battle.pact = null;
  });
}

export function concludePact(state: GameState, payload: Readonly<Record<string, unknown>>): void {
  return runInTransaction(state, () => {
    const battle = pactBattle(state);
    const flow = requirePactTransition(battle, payload, 'confirm');
    if (!flow.primary || !flow.specialty || !flow.sceneId || !flow.sceneKind) {
      throw new Error('Parcours de pacte incomplet.');
    }
    const person = state.dungeon.characters.get('npc-' + battle.npcId);
    const data = registry(state);
    if (!person || person.originNpcId !== battle.npcId || data.resolutions.some(e => e.battleId === battle.id)) {
      throw new Error('Identité ou reçu invalide.');
    }
    const npc = npcDefinitionById(battle.npcId)!;
    const enemy = battle.battle.actors.find(actor => actor.id === 'npc-' + battle.npcId);

    // 1) Résolution « recruit » directement hébergée (résidente liée par pacte,
    //    sans transfert d'esclave ni attente de chambre).
    const receiptId = state.nextId();
    const event: Resolution = { battleId: battle.id, receiptId, personId: person.id, day: state.day,
      choice: 'recruit', transfer: 'housed' };
    data.resolutions.push(event);

    // 2) Résidente liée : même personId/originNpcId, profil de raider repris du
    //    combat et de la fiche PNJ, hébergement séparé (chambre à organiser).
    let resident = [...state.dungeon.slaves.values()].find(s => s.characterId === person.id);
    if (resident) throw new Error('Une résidente existe déjà pour ce personnage.');
    resident = {
      id: state.nextId(), dungeonId: state.dungeon.id, characterId: person.id,
      originNpcId: npc.id, name: person.identity.name,
      portrait: person.identity.portrait || npcPortrait(npc.id, 'calm') || null,
      roomId: null, assignedAt: null, job: 'idle', charm: npc.cha, level: npc.rank,
      stats: npcStats(npc), obedience: 0, corruption: 0, fatigue: 0,
      bond: 'pact',
      raidHp: enemy?.hp ?? undefined, raidMaxHp: enemy?.maxHp ?? undefined,
      raidEquipped: false,
      physicalTraits: [...(person.personality.traits ?? [])],
      kinks: [...(person.preferences.liked ?? [])],
      turnOffs: [...(person.preferences.disliked ?? [])],
    };
    state.dungeon.slaves.set(resident.id, resident);
    person.status = 'resident';

    // 3) Contrat urbain choisi à la résolution, activé avec la conclusion.
    const contract: Contract = {
      id: state.nextId(), personId: person.id, revision: 1,
      primary: flow.primary, secondary: [], degree: 1, specialty: flow.specialty,
      active: true, sin: null, secondarySin: null, since: state.day,
      history: [roles[flow.primary] + ' · ' + flow.specialty],
    };
    data.contracts.push(contract);

    const scene = pactScenesFor(battle.npcId).find(entry => entry.id === flow.sceneId)!;
    const description = `Pacte scellé · ${person.identity.name} · ${roles[flow.primary]} · ${flow.specialty} · ${scene.title}`;
    person.history.push({ id: receiptId, day: state.day, description, type: 'recruit' });
    battle.phase = 'resolved';
    battle.receiptId = receiptId;
    battle.pact = null;
    battle.log.push(description);
    pushCityLog(state.city, state.day, 'urban-combat', description, () => state.nextId());
    state.dungeon.version++;
  });
}

/** Actions de la phase de résolution, parcours de pacte inclus (victoire LUST).
 * En victoire LUST, le recrutement passe par le pacte : le chemin hérité
 * « recruit » n'est plus présenté ; on conserve « Refuser » (decline). */
export function resolutionPhaseActions(state: GameState, battle: UrbanBattle) {
  if (battle.npcId === 'marraine' && (battle.cause === 'quest' || isTsunadeMarraineArcActive(state))) return resolutionActions(state, battle);
  if (battle.detail === 'lust-victory' && battle.npcId) {
    if (battle.pact) return pactStepActions(battle);
    return [
      { id: 'urban-pact-start', enabled: true, label: 'Sceller un pacte d’âme', payload: { battleId: battle.id } },
      ...resolutionActions(state, battle).filter(action => action.payload?.choice !== 'recruit'),
    ];
  }
  return resolutionActions(state, battle);
}

function pactStepActions(battle: UrbanBattle) {
  const flow = battle.pact!;
  const battleId = battle.id;
  const revision = flow.revision;
  const cancel = { id: 'urban-pact-cancel', enabled: true, label: 'Annuler', payload: { battleId, revision } };
  if (flow.step === 'contract') {
    return [
      ...(Object.keys(roles) as Role[]).flatMap(role =>
        specialties[role].map(specialty => ({
          id: 'urban-pact-contract', enabled: true, label: `${roles[role]} · ${specialty}`,
          payload: { battleId, primary: role, specialty, revision },
        })),
      ),
      cancel,
    ];
  }
  if (flow.step === 'scene') {
    return [
      ...pactScenesFor(battle.npcId!).map(scene => ({
        id: 'urban-pact-scene', enabled: true,
        label: scene.title,
        payload: { battleId, sceneId: scene.id, revision, ...('image' in scene ? { image: scene.image } : {}) },
      })),
      cancel,
    ];
  }
  return [
    { id: 'urban-pact-conclude', enabled: true, label: 'Conclure le pacte', payload: { battleId, revision } },
    cancel,
  ];
}

/** Valide et normalise le parcours de pacte restauré depuis une sauvegarde. */
export function normalizePactFlow(raw: unknown, battle: UrbanBattle, state: GameState): PactFlow | null {
  if (raw === undefined || raw === null) return null;
  if (typeof raw !== 'object' || Array.isArray(raw)) throw new TypeError('Parcours de pacte invalide.');
  const pact = raw as Partial<PactFlow>;
  const contextValid = battle.detail === 'lust-victory' && battle.phase === 'awaiting-resolution' &&
    battle.result === 'victory' && typeof battle.npcId === 'string' &&
    !state.urbanRegistry?.resolutions.some(e => e.battleId === battle.id);
  const stepValid = pact.step === 'contract' || pact.step === 'scene' || pact.step === 'confirm';
  const primaryValid = pact.primary == null || Object.hasOwn(roles, pact.primary);
  const specialtyValid = pact.specialty == null ||
    (pact.primary != null && specialties[pact.primary as Role]?.includes(pact.specialty));
  const sceneValid = pact.sceneId == null || (battle.npcId != null && pactScenesFor(battle.npcId).some(s => s.id === pact.sceneId));
  const kindValid = pact.sceneKind == null || pact.sceneKind === 'symbolic' || pact.sceneKind === 'intimate';
  const stepConsistent =
    (pact.step === 'contract' && pact.primary == null && pact.specialty == null && pact.sceneId == null) ||
    (pact.step === 'scene' && pact.primary != null && pact.specialty != null && pact.sceneId == null) ||
    (pact.step === 'confirm' && pact.primary != null && pact.specialty != null && pact.sceneId != null && pact.sceneKind != null);
  if (!contextValid || !stepValid || !primaryValid || !specialtyValid || !sceneValid || !kindValid || !stepConsistent ||
      !Number.isSafeInteger(pact.revision) || (pact.revision as number) < 1 || typeof pact.consent !== 'boolean') {
    throw new TypeError('Parcours de pacte invalide.');
  }
  return {
    step: pact.step as PactFlow['step'], revision: pact.revision as number,
    primary: (pact.primary ?? null) as Role | null, specialty: (pact.specialty ?? null) as string | null,
    sceneId: (pact.sceneId ?? null) as string | null,
    sceneKind: (pact.sceneKind ?? null) as 'symbolic' | 'intimate' | null,
    consent: pact.consent,
  };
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
      if (e.choice === 'capture' && e.transfer === 'housed') {
        const resident = residentFor(state, person.id)!;
        const npc = npcDefinitionById(person.originNpcId!);
        if (npc) resident.stats = { ...npcStats(npc), ...resident.stats };
        if (resident.raidHp !== undefined && !resident.raidMaxHp) resident.raidMaxHp = slaveMaxHp(resident);
      }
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
