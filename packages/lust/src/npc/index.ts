import {
  canSteal,
  defaultNpcBondState,
  NTR_TUNING,
  requireAdult,
  stageFor,
  type Allegiance,
  type BondStageId,
  type NpcBondState,
  type NpcChainContext,
  type NpcDomainEvent,
  type NpcEntity,
  type NpcRivalry,
  type NtrSettings,
} from '../bond.js';
import { applyBondLines, type NpcBeatKind, type NpcSceneBeat } from './catalogue.js';
import { decayAttachment, humiliate, seduce, seductionChance, type SeduceOptions, type SeduceResult } from './seduce.js';
import {
  hypnotize,
  hypnosisChance,
  npcLustAct,
  type HypnosisOptions,
  type HypnosisResult,
  type NpcLustActOptions,
  type NpcLustActResult,
} from './hypnosis.js';
import { infiltrate, type InfiltrationOptions, type InfiltrationResult } from './infiltration.js';
import { geass, purifyGeass, type GeassOptions, type GeassResult } from './geass.js';
import { breakYandere, type BreakOptions, type BreakResult, type BreakOutcome } from './break.js';

applyBondLines();

export interface NpcBondChainOptions {
  readonly day?: number;
  readonly settings?: Partial<NtrSettings>;
  /** Stats de You : alimente les chances affichées de la fiche PNJ. */
  readonly hero?: { readonly cha: number; readonly ment: number };
}

export interface NpcActionView {
  readonly id: string;
  readonly label: string;
  readonly enabled: boolean;
  readonly why: string;
  readonly chance: number | null;
  readonly cost: string;
}

export interface NpcBondDto {
  readonly npcId: string;
  readonly name: string;
  readonly stage: BondStageId;
  readonly stageLabel: string;
  readonly attachment: number;
  readonly convoitise: number;
  readonly discretion: number;
  readonly suspicion: number;
  readonly allegiance: Allegiance;
  readonly hypnoActive: boolean;
  readonly infiltrated: boolean;
  readonly geassed: boolean;
  readonly dead: boolean;
  readonly stealable: boolean;
  readonly brokenAtDay: number | null;
  readonly stolenAtDay: number | null;
  readonly actions: readonly NpcActionView[];
  readonly breakOptions: readonly BreakOutcome[];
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
  #hero: { readonly cha: number; readonly ment: number } | null = null;

  constructor(options: NpcBondChainOptions = {}) {
    this.#day = options.day ?? 1;
    this.#settings = {
      ntrEnabled: options.settings?.ntrEnabled ?? true,
      envyGazeOwned: options.settings?.envyGazeOwned ?? false,
      envyInfiltrationRank: options.settings?.envyInfiltrationRank ?? 0,
    };
    if (options.hero !== undefined) this.#hero = options.hero;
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

  advanceTick(steps = 1): void {
    this.#tick += Math.max(0, steps);
  }

  setSettings(settings: Partial<NtrSettings>): void {
    this.#settings = { ...this.#settings, ...settings };
  }

  setHero(hero: { cha: number; ment: number }): void {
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
    return hypnotize(this.#context(), this.entity(npcId), this.state(npcId), options);
  }

  lustAct(npcId: string, options: NpcLustActOptions): NpcLustActResult {
    return npcLustAct(this.#context(), this.entity(npcId), this.state(npcId), options);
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
    state.allegiance = 'hero';
    this.#metIds.add(npc.id);
    return { npcId: npc.id, allegiance: state.allegiance, tag: 'dette' };
  }

  /** Payload de la fiche PNJ : quatre jauges, palier en clair, actions et `why`. */
  dto(npcId: string): NpcBondDto {
    const npc = this.entity(npcId);
    const state = this.state(npcId);
    const stage = stageFor(state.attachment);
    const dead = this.#deadIds.has(npcId);
    return {
      npcId,
      name: npc.name,
      stage: stage.id,
      stageLabel: STAGE_LABELS[stage.id],
      attachment: state.attachment,
      convoitise: state.convoitise,
      discretion: state.discretion,
      suspicion: state.suspicion,
      allegiance: state.allegiance,
      hypnoActive: state.hypnoUntilTick > this.#tick,
      infiltrated: state.infiltrated,
      geassed: state.geassed,
      dead,
      stealable: canSteal(npc),
      brokenAtDay: state.brokenAtDay,
      stolenAtDay: state.stolenAtDay,
      actions: this.#actionsView(npc, state, stage.id, dead),
      breakOptions: stage.yandere && state.brokenAtDay === null && !dead
        ? ['denounce', 'sabotage', 'kill']
        : [],
    };
  }

  #actionsView(npc: NpcEntity, state: NpcBondState, stageId: BondStageId, dead: boolean): readonly NpcActionView[] {
    const views: NpcActionView[] = [];
    const base = { npc, state, stageId, dead };
    views.push(this.#actionView('seduce', 'Séduire', base, {
      chance: this.#hero === null ? null : seductionChance(npc, state.attachment, this.#hero.cha),
      cost: '1 action',
      enabled: !dead && this.#settings.ntrEnabled,
      why: dead ? 'Elle est morte.' : this.#settings.ntrEnabled ? '' : 'Vol de PNJ désactivé : recrutement par dette.',
    }));
    views.push(this.#actionView('hypnotize', 'Hypnotiser', base, {
      chance: this.#hero === null ? null : hypnosisChance(npc, state.attachment, this.#hero.ment),
      cost: '1 action',
      enabled: !dead && this.#settings.ntrEnabled,
      why: dead ? 'Elle est morte.' : this.#settings.ntrEnabled ? '' : 'Vol de PNJ désactivé : recrutement par dette.',
    }));
    views.push(this.#actionView('lust-act', 'Acte LUST', base, {
      chance: null,
      cost: 'sous emprise',
      enabled: !dead && this.#settings.ntrEnabled && stageFor(state.attachment).allowsLust &&
        state.hypnoUntilTick > this.#tick,
      why: dead ? 'Elle est morte.'
        : !stageFor(state.attachment).allowsLust ? 'Palier trop bas, même sous hypnose.'
        : state.hypnoUntilTick <= this.#tick ? 'Emprise expirée.' : '',
    }));
    views.push(this.#actionView('infiltrate', 'Infiltration', base, {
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
    views.push(this.#actionView('geass', 'Geass', base, {
      chance: null,
      cost: `${NTR_TUNING.geass.coherenceCost} COH + ${NTR_TUNING.geass.manaCost} mana`,
      enabled: geassEnabled,
      why: dead ? 'Elle est morte.'
        : !this.#settings.envyGazeOwned ? 'Talent « envy.trunk.gaze » (palier I d\'Envie) requis.'
        : state.convoitise < NTR_TUNING.geass.convoitiseMin ? 'Convoitise insuffisante.'
        : !canSteal(npc) ? 'PNJ non volable hors quête.'
        : state.geassed ? 'Geass déjà posé.' : '',
    }));
    views.push(this.#actionView('break', 'Break yandere', base, {
      chance: null,
      cost: '100 attachement + 100 convoitise',
      enabled: !dead && this.#settings.ntrEnabled && state.brokenAtDay === null &&
        state.attachment >= NTR_TUNING.break.attachmentRequired &&
        state.convoitise >= NTR_TUNING.break.convoitiseRequired,
      why: dead ? 'Elle est morte.'
        : state.brokenAtDay !== null ? 'Break déjà joué.'
        : state.attachment < NTR_TUNING.break.attachmentRequired ? 'Attachement < 100.'
        : state.convoitise < NTR_TUNING.break.convoitiseRequired ? 'Convoitise < 100.' : '',
    }));
    return views;
  }

  #actionView(
    id: string,
    label: string,
    _base: { npc: NpcEntity; state: NpcBondState; stageId: BondStageId; dead: boolean },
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
    };
  }
}

export { breakYandere };
export type { BreakOutcome, BreakOptions, BreakResult };
export type { NpcBeatKind, NpcSceneBeat };
