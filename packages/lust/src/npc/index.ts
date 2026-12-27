import {
  canSteal,
  defaultNpcBondState,
  NTR_TUNING,
  requireAdult,
  setAllegiance,
  stageFor,
  type Allegiance,
  type BondStageId,
  type NpcBondState,
  type NpcChainContext,
  type NpcDomainEvent,
  type NpcEntity,
  type NpcRivalry,
  type NtrSettings,
  type SatisfyRoute,
} from '../bond.js';
import { applyBondLines, type NpcBeatKind, type NpcSceneBeat } from './catalogue.js';
import { decayAttachment, humiliate, seduce, seductionChance, type SeduceOptions, type SeduceResult } from './seduce.js';
import {
  hypnotize,
  hypnosisChance,
  npcLustAct,
  type HeritageHypnosisTuning,
  type HypnosisOptions,
  type HypnosisResult,
  type NpcLustActOptions,
  type NpcLustActResult,
} from './hypnosis.js';
import { infiltrate, type InfiltrationOptions, type InfiltrationResult } from './infiltration.js';
import { geass, purifyGeass, type GeassOptions, type GeassResult } from './geass.js';
import { breakYandere, type BreakOptions, type BreakResult, type BreakOutcome } from './break.js';
import { corruptClergy, type CorruptClergyOptions, type CorruptClergyResult } from './corrupt.js';
import { satisfy, type SatisfyOptions, type SatisfyResult } from './satisfy.js';
import { LustMachine } from '../machine.js';
import { MAX_LUST } from '../stages.js';
import { LUST_ACTS, lustActBlockReason, type LustActFamily } from './lustActs.js';
import type { ActTag } from '../domination.js';

applyBondLines();

export interface NpcBondChainOptions {
  readonly day?: number;
  readonly settings?: Partial<NtrSettings>;
  /** Stats de You : alimente les chances affichées de la fiche PNJ. */
  readonly hero?: {
    readonly cha: number;
    readonly ment: number;
    /** Réglages d'hypnose issus de l'héritage d'origine (fiche ET jet serveur). */
    readonly hypnosisTuning?: HeritageHypnosisTuning;
  };
  /**
   * Débit des ressources de You (geass, purification) : les callbacks jettent
   * eux-mêmes en cas d'insuffisance, avant toute mutation de la chaîne.
   */
  readonly spendCoherence?: (amount: number) => void;
  readonly spendMana?: (amount: number) => void;
  readonly mana?: number;
}

export interface NpcActionView {
  readonly id: string;
  readonly label: string;
  readonly enabled: boolean;
  readonly why: string;
  readonly chance: number | null;
  readonly cost: string;
}

export interface NpcLustActView {
  readonly id: ActTag;
  readonly label: string;
  readonly family: LustActFamily;
  readonly enabled: boolean;
  readonly why: string;
  readonly convoitise: number;
  readonly lust: number;
}

export interface NpcBondDto {
  readonly npcId: string;
  readonly characterId: string;
  readonly name: string;
  readonly stage: BondStageId;
  readonly stageLabel: string;
  readonly attachment: number;
  readonly convoitise: number;
  readonly lust: number;
  readonly undressed: number;
  readonly armorBroken: boolean;
  readonly discretion: number;
  readonly suspicion: number;
  readonly allegiance: Allegiance;
  readonly hypnoActive: boolean;
  readonly infiltrated: boolean;
  readonly geassed: boolean;
  readonly dead: boolean;
  readonly stealable: boolean;
  readonly brokenAtDay: number | null;
  readonly betrayalOutcome: BreakOutcome | null;
  readonly satisfyRoute: SatisfyRoute | null;
  readonly holderKilledAtDay: number | null;
  readonly devotion: number;
  readonly satisfyCount: number;
  readonly geassAtDay: number | null;
  /** Jauge de rupture psychique (0-100) et état brisé / corrompu. */
  readonly psyche: number;
  readonly psycheBroken: boolean;
  readonly corrupted: boolean;
  readonly corruptible: boolean;
  readonly actions: readonly NpcActionView[];
  readonly acts: readonly NpcLustActView[];
  readonly breakOptions: readonly BreakOutcome[];
}

/**
 * État persistable de la chaîne : la machine est reconstruite à chaque appel,
 * cet instantané est la seule chose que l'appelant conserve (sauvegarde).
 */
export interface NpcChainSnapshot {
  readonly day: number;
  readonly tick: number;
  readonly states: readonly NpcBondState[];
  readonly metIds: readonly string[];
  readonly everHypnotized: readonly string[];
  readonly deadIds: readonly string[];
  readonly rivalries: readonly NpcRivalry[];
  /** Journal tronqué côté appelant : seuls les événements récents survivent. */
  readonly journal: readonly NpcDomainEvent[];
  readonly dailyAttachment: Readonly<Record<string, number>>;
  readonly dailyConvoitise: Readonly<Record<string, number>>;
  readonly visitedToday: readonly string[];
  readonly lust: Readonly<Record<string, number>>;
}

function clampHundred(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(100, Math.round(value)));
}

function normalizeBetrayal(entry: Record<string, unknown>): BreakOutcome | null {
  const outcome = entry.betrayalOutcome;
  return optionalDay(entry.brokenAtDay) !== null &&
    (outcome === 'denounce' || outcome === 'sabotage' || outcome === 'kill') ? outcome : null;
}

function optionalDay(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? Math.floor(value) : null;
}

/** Normalisation défensive d'un instantané restauré (sauvegarde ancienne ou corrompue). */
export function normalizeNpcChainSnapshot(raw: unknown, day: number,
  entities: Readonly<Record<string, Pick<NpcEntity, 'outfitLayers' | 'hasArmor'>>> = {}): NpcChainSnapshot {
  const ALLEGIANCES: readonly string[] = ['holder', 'contested', 'hero', 'geass'];
  const source = (raw !== null && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const stringList = (value: unknown): string[] =>
    Array.isArray(value) ? value.filter((entry): entry is string => typeof entry === 'string') : [];
  const deadIds = new Set(stringList(source.deadIds));
  const statesRaw = Array.isArray(source.states) ? source.states : [];
  const states = statesRaw
    .filter((entry): entry is Record<string, unknown> => entry !== null && typeof entry === 'object')
    .map((entry) => {
      const npcId = typeof entry.npcId === 'string' ? entry.npcId : '';
      const holderId = typeof entry.holderId === 'string' ? entry.holderId : null;
      const allegiance = (ALLEGIANCES.includes(entry.allegiance as string) ? entry.allegiance : 'contested') as Allegiance;
      const psycheBrokenAtDay = optionalDay(entry.psycheBrokenAtDay);
      return {
        npcId,
        attachment: clampHundred(entry.attachment),
        convoitise: clampHundred(entry.convoitise),
        undressed: Math.min(Math.max(0, Math.min(3, entities[npcId]?.outfitLayers ?? 2)),
          typeof entry.undressed === 'number' && Number.isFinite(entry.undressed) ? Math.max(0, Math.floor(entry.undressed)) : 0),
        armorBroken: entities[npcId]?.hasArmor === true && entry.armorBroken === true,
        // Un holder mort ou absent ne peut pas détenir l'allégeance.
        allegiance: allegiance === 'holder' && (holderId === null || deadIds.has(holderId))
          ? 'contested' as Allegiance
          : allegiance,
        holderId,
        hypnoUntilTick: optionalDay(entry.hypnoUntilTick) ?? 0,
        hypnosisSuccesses: optionalDay(entry.hypnosisSuccesses) ?? (Array.isArray(source.everHypnotized) && source.everHypnotized.includes(entry.npcId) ? 1 : 0),
        infiltrated: entry.infiltrated === true,
        discretion: clampHundred(entry.discretion ?? 100),
        suspicion: clampHundred(entry.suspicion),
        geassed: entry.geassed === true,
        geassEverApplied: entry.geassEverApplied === true || entry.geassed === true,
        brokenAtDay: optionalDay(entry.brokenAtDay),
        betrayalOutcome: normalizeBetrayal(entry),
        holderKilledAtDay: optionalDay(entry.brokenAtDay) !== null && entry.betrayalOutcome === 'kill'
          ? optionalDay(entry.holderKilledAtDay) : null,
        devotion: clampHundred(entry.devotion),
        satisfyCount: optionalDay(entry.satisfyCount) ?? 0,
        // `stolenAtDay` est l'ancien nom du champ : lecture de compatibilité
        // des sauvegardes antérieures au renommage.
        geassAtDay: optionalDay(entry.geassAtDay ?? entry.stolenAtDay),
        psyche: clampHundred(entry.psyche ?? 0),
        // Une rupture psychique ne peut pas avoir eu lieu dans le futur.
        psycheBrokenAtDay: psycheBrokenAtDay === null ? null : Math.min(psycheBrokenAtDay, day),
        corrupted: entry.corrupted === true,
        corruptedAtDay: optionalDay(entry.corruptedAtDay),
      };
    })
    .filter((entry) => entry.npcId !== '');
  const counterRecord = (value: unknown): Record<string, number> => {
    if (value === null || typeof value !== 'object') return {};
    const entries = Object.entries(value as Record<string, unknown>)
      .filter((entry): entry is [string, number] => typeof entry[0] === 'string' && typeof entry[1] === 'number' && Number.isFinite(entry[1]))
      .map((entry) => [entry[0], Math.max(0, Math.floor(entry[1]))] as const);
    return Object.fromEntries(entries);
  };
  const journalRaw = Array.isArray(source.journal) ? source.journal : [];
  const journal = journalRaw
    .filter((entry): entry is Record<string, unknown> => entry !== null && typeof entry === 'object')
    .filter((entry) => typeof entry.type === 'string' && typeof entry.npcId === 'string')
    .map((entry) => ({
      type: entry.type as NpcDomainEvent['type'],
      npcId: entry.npcId as string,
      holderId: typeof entry.holderId === 'string' ? entry.holderId : null,
      day: optionalDay(entry.day) ?? day,
      delta: typeof entry.delta === 'number' && Number.isFinite(entry.delta) ? entry.delta : 0,
    }));
  return {
    day: optionalDay(source.day) ?? day,
    tick: optionalDay(source.tick) ?? 0,
    states,
    metIds: stringList(source.metIds),
    everHypnotized: stringList(source.everHypnotized),
    deadIds: stringList(source.deadIds),
    rivalries: Array.isArray(source.rivalries)
      ? source.rivalries
          .filter((entry): entry is Record<string, unknown> => entry !== null && typeof entry === 'object')
          .filter((entry) => typeof entry.holderId === 'string' && typeof entry.npcId === 'string')
          .map((entry) => ({
            holderId: entry.holderId as string,
            npcId: entry.npcId as string,
            sinceDay: optionalDay(entry.sinceDay) ?? day,
          }))
      : [],
    journal,
    dailyAttachment: counterRecord(source.dailyAttachment),
    dailyConvoitise: counterRecord(source.dailyConvoitise),
    visitedToday: stringList(source.visitedToday),
    lust: Object.fromEntries(Object.entries(source.lust && typeof source.lust === 'object' ? source.lust as Record<string, unknown> : {})
      .filter((entry): entry is [string, number] => typeof entry[1] === 'number' && Number.isFinite(entry[1]))
      .map(([id, value]) => [id, Math.max(0, Math.min(MAX_LUST, value))])),
  };
}

const STAGE_LABELS: Readonly<Record<BondStageId, string>> = Object.freeze({
  neutral: 'Neutre',
  curious: 'Curieuse',
  attracted: 'Attirée',
  in_love: 'Amoureuse',
  yandere: 'Yandere',
});

/**
 * Machine du vol de PNJ : seul détenteur de l'état mutable (NpcBondState,
 * compteurs quotidiens, journal du domaine). Les modules d'action ne
 * manipulent que l'état qu'elle leur confie.
 */
export class NpcBondChain {
  #npcs = new Map<string, NpcEntity>();
  #states = new Map<string, NpcBondState>();
  #machines = new Map<string, LustMachine>();
  #day: number;
  #tick = 0;
  #settings: NtrSettings;
  #journal: NpcDomainEvent[] = [];
  #metIds = new Set<string>();
  #everHypnotized = new Set<string>();
  #deadIds = new Set<string>();
  #rivalries: NpcRivalry[] = [];
  #dailyAttachment = new Map<string, number>();
  #dailyConvoitise = new Map<string, number>();
  #visitedToday = new Set<string>();
  #hero: {
    readonly cha: number;
    readonly ment: number;
    readonly hypnosisTuning?: HeritageHypnosisTuning;
  } | null = null;
  #spendCoherence: ((amount: number) => void) | undefined;
  #spendMana: ((amount: number) => void) | undefined;
  #mana: number | undefined;

  constructor(options: NpcBondChainOptions = {}) {
    this.#day = options.day ?? 1;
    this.#settings = {
      ntrEnabled: options.settings?.ntrEnabled ?? true,
      envyGazeOwned: options.settings?.envyGazeOwned ?? false,
      envyInfiltrationRank: options.settings?.envyInfiltrationRank ?? 0,
      lustDailyCapBonus: Math.max(0, Math.floor(options.settings?.lustDailyCapBonus ?? 0)),
      oralLustBonusPercent: options.settings?.oralLustBonusPercent ?? 0,
    };
    if (options.hero !== undefined) this.#hero = options.hero;
    this.#spendCoherence = options.spendCoherence;
    this.#spendMana = options.spendMana;
    this.#mana = options.mana;
  }

  get day(): number {
    return this.#day;
  }

  get tick(): number {
    return this.#tick;
  }

  get settings(): NtrSettings {
    return this.#settings;
  }

  get journal(): readonly NpcDomainEvent[] {
    return this.#journal;
  }

  get rivalries(): readonly NpcRivalry[] {
    return this.#rivalries;
  }

  get deadIds(): readonly string[] {
    return [...this.#deadIds];
  }

  drainJournal(): readonly NpcDomainEvent[] {
    const drained = this.#journal;
    this.#journal = [];
    return drained;
  }

  setDay(day: number): void {
    this.#day = day;
  }

  setTick(tick: number): void {
    this.#tick = Math.max(0, tick);
  }

  advanceTick(steps = 1): void {
    this.#tick += Math.max(0, steps);
  }

  setSettings(settings: Partial<NtrSettings>): void {
    this.#settings = { ...this.#settings, ...settings };
  }

  setHero(hero: { cha: number; ment: number; hypnosisTuning?: HeritageHypnosisTuning }): void {
    this.#hero = hero;
  }

  /** Enregistre un PNJ adulte : tout autre cas est refusé explicitement. */
  register(npc: NpcEntity): NpcBondState {
    if (this.#states.has(npc.id)) {
      throw new Error(`« ${npc.name} » est déjà enregistrée dans la chaîne.`);
    }
    if (npc.adult !== true) {
      throw new Error(`« ${npc.name} » n'est pas marquée adulte : aucune scène ni tag NTR.`);
    }
    const state = defaultNpcBondState(npc);
    this.#npcs.set(npc.id, npc);
    this.#states.set(npc.id, state);
    return state;
  }

  entity(npcId: string): NpcEntity {
    const npc = this.#npcs.get(npcId);
    if (npc === undefined) {
      throw new Error(`PNJ inconnu « ${npcId} » : enregistre-le d'abord.`);
    }
    return npc;
  }

  state(npcId: string): NpcBondState {
    const state = this.#states.get(npcId);
    if (state === undefined) {
      throw new Error(`PNJ inconnu « ${npcId} » : enregistre-le d'abord.`);
    }
    return state;
  }

  /** Identifiants enregistrés, dans l'ordre d'insertion (résolution journalière stable). */
  npcIds(): readonly string[] {
    return [...this.#states.keys()];
  }

  isStealable(npcId: string): boolean {
    return canSteal(this.entity(npcId));
  }

  /** Passage de jour : décroissance d'attachement sans visite, repos de discrétion, reset des plafonds. */
  rollDay(nextDay?: number): void {
    if (nextDay !== undefined) this.#day = nextDay;
    for (const state of this.#states.values()) {
      decayAttachment(this.#context(), state);
      if (state.discretion < 100) state.discretion = 100;
    }
    this.#dailyAttachment.clear();
    this.#dailyConvoitise.clear();
    this.#visitedToday.clear();
  }

  seduce(npcId: string, options: SeduceOptions): SeduceResult {
    return seduce(this.#context(), this.entity(npcId), this.state(npcId), options);
  }

  humiliate(npcId: string): number {
    return humiliate(this.entity(npcId), this.state(npcId));
  }

  hypnotize(npcId: string, options: HypnosisOptions): HypnosisResult {
    // Fiche et jet serveur partagent les mêmes réglages d'héritage.
    return hypnotize(this.#context(), this.entity(npcId), this.state(npcId), {
      ...options,
      heritageTuning: options.heritageTuning ?? this.#hero?.hypnosisTuning,
    });
  }

  lustAct(npcId: string, options: Omit<NpcLustActOptions, 'machine'>): NpcLustActResult {
    const result = npcLustAct(this.#context(), this.entity(npcId), this.state(npcId), { ...options, machine: this.#machineOf(npcId) });
    if (this.#mana !== undefined) this.#mana -= LUST_ACTS[options.act].manaCost;
    return result;
  }

  #machineOf(npcId: string): LustMachine {
    let machine = this.#machines.get(npcId);
    if (!machine) {
      machine = new LustMachine(this.entity(npcId).name);
      this.#machines.set(npcId, machine);
    }
    return machine;
  }

  infiltrate(npcId: string, options: InfiltrationOptions): InfiltrationResult {
    return infiltrate(this.#context(), this.entity(npcId), this.state(npcId), options);
  }

  geass(npcId: string, options: GeassOptions): GeassResult {
    return geass(this.#context(), this.entity(npcId), this.state(npcId), options);
  }

  purify(npcId: string): ReturnType<typeof purifyGeass> {
    return purifyGeass(this.#context(), this.entity(npcId), this.state(npcId));
  }

  break(npcId: string, options: BreakOptions): BreakResult {
    return breakYandere(this.#context(), this.entity(npcId), this.state(npcId), options);
  }

  satisfy(npcId: string, options: SatisfyOptions): SatisfyResult {
    return satisfy(this.#context(), this.entity(npcId), this.state(npcId), options);
  }

  /** Corruption d'une membre du clergé dont la psyché est brisée. */
  corrupt(npcId: string, options: CorruptClergyOptions): CorruptClergyResult {
    return corruptClergy(this.#context(), this.entity(npcId), this.state(npcId), options);
  }

  /**
   * Recrutement par dette : le remplacement imposé quand le réglage NTR est
   * coupé. La chaîne reste intacte côté données, les quêtes ne sont pas perdues.
   */
  recruitByDette(npcId: string): { npcId: string; allegiance: Allegiance; tag: 'dette' } {
    const npc = this.entity(npcId);
    requireAdult(npc);
    if (this.#settings.ntrEnabled) {
      throw new Error('Le vol de PNJ est actif : le recrutement par dette est masqué.');
    }
    if (this.#deadIds.has(npc.id)) {
      throw new Error(`« ${npc.name} » est morte : aucune action NTR.`);
    }
    const state = this.state(npcId);
    setAllegiance(state, 'hero');
    this.#metIds.add(npc.id);
    return { npcId: npc.id, allegiance: state.allegiance, tag: 'dette' };
  }

  /** Instantané persistable de la chaîne (états clonés, compteurs quotidiens inclus). */
  snapshot(): NpcChainSnapshot {
    return {
      day: this.#day,
      tick: this.#tick,
      states: [...this.#states.values()].map((entry) => ({ ...entry })),
      metIds: [...this.#metIds],
      everHypnotized: [...this.#everHypnotized],
      deadIds: [...this.#deadIds],
      rivalries: this.#rivalries.map((entry) => ({ ...entry })),
      journal: this.#journal.map((entry) => ({ ...entry })),
      dailyAttachment: Object.fromEntries(this.#dailyAttachment),
      dailyConvoitise: Object.fromEntries(this.#dailyConvoitise),
      visitedToday: [...this.#visitedToday],
      lust: Object.fromEntries([...this.#machines].map(([id, machine]) => [id, machine.value])),
    };
  }

  /** Restaure un instantané : les PNJ inconnus sont ignorés explicitement. */
  restore(snapshot: NpcChainSnapshot): void {
    this.#day = snapshot.day;
    this.#tick = snapshot.tick;
    this.#journal = snapshot.journal.map((entry) => ({ ...entry }));
    this.#metIds = new Set(snapshot.metIds);
    this.#everHypnotized = new Set(snapshot.everHypnotized);
    this.#deadIds = new Set(snapshot.deadIds);
    this.#rivalries = snapshot.rivalries.map((entry) => ({ ...entry }));
    this.#dailyAttachment = new Map(Object.entries(snapshot.dailyAttachment));
    this.#dailyConvoitise = new Map(Object.entries(snapshot.dailyConvoitise));
    this.#visitedToday = new Set(snapshot.visitedToday);
    this.#machines = new Map();
    for (const [id, value] of Object.entries(snapshot.lust ?? {})) {
      if (this.#npcs.has(id)) this.#machineOf(id).resync(value);
    }
    for (const entry of snapshot.states) {
      if (this.#states.has(entry.npcId)) {
        const npc = this.entity(entry.npcId);
        const layers = Math.max(0, Math.min(3, npc.outfitLayers ?? 2));
        this.#states.set(entry.npcId, { ...entry,
          undressed: Math.max(0, Math.min(layers, entry.undressed ?? 0)),
          armorBroken: npc.hasArmor === true && entry.armorBroken === true });
      }
    }
  }

  /** Payload de la fiche PNJ : quatre jauges, palier en clair, actions et `why`. */
  dto(npcId: string): NpcBondDto {
    const npc = this.entity(npcId);
    const state = this.state(npcId);
    const stage = stageFor(state.attachment);
    const dead = this.#deadIds.has(npcId);
    return {
      npcId,
      characterId: `npc-${npcId}`,
      name: npc.name,
      stage: stage.id,
      stageLabel: STAGE_LABELS[stage.id],
      attachment: state.attachment,
      convoitise: state.convoitise,
      lust: this.#machines.get(npcId)?.value ?? 0,
      undressed: state.undressed,
      armorBroken: state.armorBroken,
      discretion: state.discretion,
      suspicion: state.suspicion,
      allegiance: state.allegiance,
      hypnoActive: state.hypnoUntilTick > this.#tick,
      infiltrated: state.infiltrated,
      geassed: state.geassed,
      dead,
      stealable: canSteal(npc),
      brokenAtDay: state.brokenAtDay,
      betrayalOutcome: state.betrayalOutcome ?? null,
      satisfyRoute: state.brokenAtDay === null ? null : state.betrayalOutcome === 'kill' ? 'yandere' : 'love',
      holderKilledAtDay: state.holderKilledAtDay ?? null,
      devotion: state.devotion ?? 0,
      satisfyCount: state.satisfyCount ?? 0,
      geassAtDay: state.geassAtDay,
      psyche: state.psyche ?? 0,
      psycheBroken: (state.psycheBrokenAtDay ?? null) !== null,
      corrupted: state.corrupted === true,
      corruptible: npc.oath === 'church' && (state.psycheBrokenAtDay ?? null) !== null && state.corrupted !== true && !dead,
      actions: this.#actionsView(npc, state, dead),
      acts: Object.values(LUST_ACTS).map(definition => {
        const why = lustActBlockReason(npc, state, definition.id, {
          dead, enabled: this.#settings.ntrEnabled, tick: this.#tick,
          dailyCapBonus: this.#settings.lustDailyCapBonus,
          dailyUsed: this.#dailyConvoitise.get(npc.id) ?? 0,
          mana: this.#mana,
        });
        return { id: definition.id, label: definition.label, family: definition.family,
          enabled: why === '', why, convoitise: definition.convoitise, lust: definition.lust };
      }),
      breakOptions: this.#breakGate(npc, state).outcomes,
    };
  }

  /**
   * Gate unique du break yandere : partagée par la fiche DTO (breakOptions)
   * et la vue d'action, pour que les deux ne divergent jamais.
   */
  #breakGate(npc: NpcEntity, state: NpcBondState): { enabled: boolean; why: string; outcomes: readonly BreakOutcome[] } {
    const dead = this.#deadIds.has(npc.id);
    if (dead) return { enabled: false, why: 'Elle est morte.', outcomes: [] };
    if (!this.#settings.ntrEnabled) {
      return { enabled: false, why: 'Vol de PNJ désactivé : recrutement par dette.', outcomes: [] };
    }
    if (state.brokenAtDay !== null) return { enabled: false, why: 'Break déjà joué.', outcomes: [] };
    if (!stageFor(state.attachment).yandere) {
      return { enabled: false, why: 'Palier yandere requis.', outcomes: [] };
    }
    if (state.attachment < NTR_TUNING.break.attachmentRequired) {
      return { enabled: false, why: 'Attachement < 100.', outcomes: [] };
    }
    if (state.convoitise < NTR_TUNING.break.convoitiseRequired) {
      return { enabled: false, why: 'Convoitise < 100.', outcomes: [] };
    }
    const outcomes: readonly BreakOutcome[] =
      state.holderId !== null && state.holderId !== npc.id && !this.#deadIds.has(state.holderId)
        ? ['denounce', 'sabotage', 'kill']
        : ['denounce', 'sabotage'];
    return { enabled: true, why: '', outcomes };
  }

  #actionsView(npc: NpcEntity, state: NpcBondState, dead: boolean): readonly NpcActionView[] {
    const views: NpcActionView[] = [];
    views.push(this.#actionView('seduce', 'Séduire', {
      chance: this.#hero === null ? null : seductionChance(npc, state.attachment, this.#hero.cha),
      cost: '1 action',
      enabled: !dead && this.#settings.ntrEnabled,
      why: dead ? 'Elle est morte.' : this.#settings.ntrEnabled ? '' : 'Vol de PNJ désactivé : recrutement par dette.',
    }));
    views.push(this.#actionView('hypnotize', 'Hypnotiser', {
      chance: this.#hero === null ? null : hypnosisChance(npc, state.attachment, this.#hero.ment, state.hypnoUntilTick > this.#tick, state.hypnosisSuccesses ?? (this.#everHypnotized.has(npc.id) ? 1 : 0), this.#hero.hypnosisTuning),
      cost: '1 action',
      enabled: !dead && this.#settings.ntrEnabled,
      why: dead ? 'Elle est morte.' : this.#settings.ntrEnabled ? '' : 'Vol de PNJ désactivé : recrutement par dette.',
    }));
    views.push(this.#actionView('infiltrate', 'Infiltration', {
      chance: null,
      cost: 'discrétion',
      enabled: !dead && this.#settings.ntrEnabled && stageFor(state.attachment).allowsInfiltration &&
        state.discretion > 0 && this.#everHypnotized.has(npc.id),
      why: dead ? 'Elle est morte.'
        : state.attachment < NTR_TUNING.infiltration.attachmentMin ? 'Attachement < 75.'
        : !this.#everHypnotized.has(npc.id) ? 'Aucune emprise préalable.'
        : state.discretion <= 0 ? 'Discrétion épuisée jusqu’au repos du jour.' : '',
    }));
    const geassEnabled = !dead && this.#settings.ntrEnabled && this.#settings.envyGazeOwned &&
      state.convoitise >= NTR_TUNING.geass.convoitiseMin && canSteal(npc) && !state.geassed;
    views.push(this.#actionView('geass', 'Geass', {
      chance: null,
      cost: `${NTR_TUNING.geass.coherenceCost} COH + ${NTR_TUNING.geass.manaCost} mana`,
      enabled: geassEnabled,
      why: dead ? 'Elle est morte.'
        : !this.#settings.envyGazeOwned ? 'Talent « envy.trunk.gaze » (palier I d\'Envie) requis.'
        : state.convoitise < NTR_TUNING.geass.convoitiseMin ? 'Convoitise insuffisante.'
        : !canSteal(npc) ? 'PNJ non volable hors quête.'
        : state.geassed ? 'Geass déjà posé.' : '',
    }));
    const breakGate = this.#breakGate(npc, state);
    views.push(this.#actionView('break', 'Break yandere', {
      chance: null,
      cost: '100 attachement + 100 convoitise',
      enabled: breakGate.enabled,
      why: breakGate.why,
    }));
    views.push(this.#actionView('satisfy', 'Soumettre', {
      chance: state.brokenAtDay === null ? null : state.betrayalOutcome === 'kill'
        ? NTR_TUNING.satisfy.yandereChance : NTR_TUNING.satisfy.loveChance,
      cost: 'action',
      enabled: !dead && this.#settings.ntrEnabled && state.brokenAtDay !== null,
      why: dead ? 'Elle est morte.' : state.brokenAtDay === null ? 'Break requis.' : '',
    }));
    const humiliateFloor = stageFor(state.attachment).attachmentMin;
    views.push(this.#actionView('humiliate', 'Humilier', {
      chance: null,
      cost: '1 action',
      enabled: !dead && this.#settings.ntrEnabled && state.attachment > humiliateFloor,
      why: dead ? 'Elle est morte.'
        : !this.#settings.ntrEnabled ? 'Vol de PNJ désactivé : recrutement par dette.'
        : state.attachment <= humiliateFloor ? 'Plancher du palier atteint : humiliation refusée.' : '',
    }));
    return views;
  }

  #actionView(
    id: string,
    label: string,
    view: { chance: number | null; cost: string; enabled: boolean; why: string },
  ): NpcActionView {
    return { id, label, enabled: view.enabled, why: view.why, chance: view.chance, cost: view.cost };
  }

  #context(): NpcChainContext {
    return {
      day: this.#day,
      tick: this.#tick,
      settings: this.#settings,
      journal: this.#journal,
      metIds: this.#metIds,
      everHypnotized: this.#everHypnotized,
      deadIds: this.#deadIds,
      rivalries: this.#rivalries,
      dailyAttachment: this.#dailyAttachment,
      dailyConvoitise: this.#dailyConvoitise,
      visitedToday: this.#visitedToday,
      ...(this.#spendCoherence === undefined ? {} : { spendCoherence: this.#spendCoherence }),
      ...(this.#spendMana === undefined ? {} : { spendMana: this.#spendMana }),
    };
  }
}

export { breakYandere };
export type { BreakOutcome, BreakOptions, BreakResult };
export { satisfy } from './satisfy.js';
export type { SatisfyOptions, SatisfyResult };
export type { NpcBeatKind, NpcSceneBeat };
