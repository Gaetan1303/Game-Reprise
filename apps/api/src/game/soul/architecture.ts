import { validContracts, type Contract } from './catalog.js';
import { soulFactions } from '../../../../../packages/content/src/soulFactions.js';
import { powerContext, slotLimits, fitsTrap } from '../../../../../packages/content/src/soulContexts.js';
import { soulPaths, soulPowers, soulSignatures } from '../../../../../packages/content/src/soul.js';
import type { GameState } from '../state/types.js';
import { grantProgressionReward } from '../progression/rewards.js';

import { mutations, type MutationRecord } from './mutations.js';
export { mutations } from './mutations.js';
export const hybrids = [
  {id:'scarlet-architect', title:'Architecte écarlate', paths:['blood','laws'], power:'hybrid.vital-seal'},
  {id:'draconic-tyrant', title:'Tyran draconique', paths:['blood','beasts'], power:'hybrid.draconic-adaptation'},
  {id:'dimensional-architect', title:'Architecte dimensionnel', paths:['shadows','laws'], power:'hybrid.passage'},
  {id:'bio-architect', title:'Bio-Architecte', paths:['blood','surface'], power:'hybrid.organic-implant'},
];
export function activeHybrids(s: SoulState) {
  return hybrids.filter(h=>h.paths.every(path=>(s.mastery[path] ?? 0)>=100 && s.active.some(id=>pathOf(id)===path)));
}
export function levelCap(level: number, chapter: number) { return Math.max(level, 10 + 10 * chapter); }
export interface SoulState {
  mutationHistory: MutationRecord[];
  sanctuaryLevel: number;
  factionStanding: Record<string,number>;
  lastAudienceDay: number;
  origin: string | null;
  seed: number;
  instanceMastery: Record<string, number>;
  chapter: number;
  milestones: string[];
  receipts: { id: string; fingerprint: string; feedback?: Record<string, unknown> }[];
  ritual: { mode: 'configure' | 'stabilize' | 'analyze-mutation' | 'treat' | 'pact'; ids: string[]; target: string | null; due: number; attending: boolean } | null;
  analysis: {signature: string; due: number} | null;
  analyzed: string[];
  quality: Record<string, number>;
  pactUntil: number | null;
  debt: {nextLoss: number} | null;
  mutations: string[];
  knownMutations: string[];
  title: string | null;
  hybridsSeen: string[];
  operation: { kind: 'assimilate' | 'evolve'; signature: string; due: number; attending: boolean; score: number; roll: number } | null;
  report: string;
  fragments: string[];
  assimilated: string[];
  active: string[];
  mastery: Record<string, number>;
  specialization: Record<string, number>;
  learned: string[];
  prepared: string[];
  trapPrepared: string[];
  partial: Record<string,number>;
  contracts: Contract[];
  resonanceResource: number;
  recoveryMinutes: Record<string, number>;
  coherence: number;
  presets: Record<string, string[]>;
}

export function newSoul(): SoulState {
  return { mutationHistory: [], sanctuaryLevel: 1, factionStanding: {}, lastAudienceDay: 0, origin: null, seed: 7919, instanceMastery: {}, chapter: 1, receipts: [], milestones: [], ritual: null, analysis: null, analyzed: [], quality: {}, pactUntil: null, debt: null, mutations: [], knownMutations: [], title: null, hybridsSeen: [], operation: null, report: "", fragments: [], assimilated: [], active: [], mastery: {}, specialization: {},
    learned: [], prepared: [], trapPrepared: [], partial: {}, contracts: [], resonanceResource: 0, recoveryMinutes: {}, coherence: 100, presets: {} };
}

export function pathOf(id: string) { return id.split('.')[0]!; }
export function availablePowers(soul: SoulState) {
  const paths = new Set(soul.active.map(pathOf));
  const hybridIds = new Set(activeHybrids(soul).map(h=>h.power));
  return soulPowers.filter(p => hybridIds.has(p.id) || paths.has(pathOf(p.id)) && (p.rank === 'I' || soul.learned.includes(p.id)));
}
export function prepared(soul: SoulState, id: string) { return soul.coherence > 0 && soul.prepared.includes(id); }
export function capacity(level: number) { return 40 + 2 * (level - 1); }
export function signatureLoad(id: string, mastery: Record<string, number>) {
  const base = soulPaths.find(path => path.id === pathOf(id))!.load;
  const discount = Math.min(30, Math.floor((mastery[id] ?? 0) / 10));
  return Math.ceil(base * (100 - discount) / 100);
}
export function architectureLoad(ids: string[], mastery: Record<string, number>) {
  return [...new Set(ids)].reduce((total, id) => total + signatureLoad(id, mastery), 0);
}
export function awaken(soul: SoulState, id: unknown) {
  if (soul.origin !== null) throw new Error('Premier Éveil déjà accompli.');
  const signature = soulSignatures.find(s => s.id === id);
  if (!signature) throw new Error('Choisissez une signature du Premier Éveil.');
  soul.origin = signature.id;
  soul.quality[signature.id] = 1;
  soul.assimilated.push(signature.id);
  soul.active.push(signature.id);
  soul.prepared = availablePowers(soul).map(p => p.id);
  soul.trapPrepared = soul.prepared.filter(fitsTrap);
}
export function gainMastery(target: SoulState | Pick<GameState, 'player' | 'day' | 'progression'>, path: string, gain: number) {
  const state = 'player' in target ? target : null;
  const soul = 'player' in target ? target.player.soul : target;
  const before = soul.mastery[path] ?? 0;
  const after = before + gain;
  soul.mastery[path] = after;
  for (const h of activeHybrids(soul)) if (!soul.hybridsSeen.includes(h.id)) soul.hybridsSeen.push(h.id);
  const contributor = soul.active.find(id => pathOf(id) === path);
  if (contributor) soul.instanceMastery[contributor] = (soul.instanceMastery[contributor] ?? 0) + gain;
  for (const [threshold, points] of [[100,2],[200,1],[300,3],[450,2],[700,4],[950,2],[1200,2],[1500,5],[2000,2],[2500,2]] as const) {
    if (before >= threshold || after < threshold) continue;
    if (state) {
      grantProgressionReward(state, {
        id: `mastery-${path}-${threshold}`,
        sourceId: `${path}:${threshold}`,
        sourceType: 'maîtrise',
        budgetId: 'mastery',
        generalPoints: 0,
        specializationPoints: points,
        targetPathId: path,
      });
    } else {
      soul.specialization[path] = (soul.specialization[path] ?? 0) + points;
    }
  }
}
export function validateSoul(value: unknown): value is SoulState {
  if (!value || typeof value !== 'object') return false;
  const s = value as SoulState;
  const signatures = new Set<string>(soulSignatures.map(x => x.id));
  const powers = new Set<string>(soulPowers.map(x => x.id));
  const unique = (list: unknown, valid: Set<string>) => Array.isArray(list) && list.every(x => valid.has(x)) && new Set(list).size === list.length;
  const record = (r: unknown) => r !== null && typeof r === 'object' && !Array.isArray(r);
  const points = (r: Record<string, number>) => record(r) && Object.entries(r).every(([k,n]) =>
    soulPaths.some(p => p.id === k) && Number.isSafeInteger(n) && n >= 0);
  return Array.isArray(s.mutationHistory) && s.mutationHistory.every(entry=>record(entry) && mutations.some(m=>m.id===entry.id) &&
    ['assimilation','evolution','fragmentation','pact'].includes(entry.source) && Number.isSafeInteger(entry.acquired) && entry.acquired>=0 &&
    (entry.expires===null || Number.isSafeInteger(entry.expires) && entry.expires>=entry.acquired) &&
    (entry.removed===null || Number.isSafeInteger(entry.removed) && entry.removed>=entry.acquired)) &&
    Number.isInteger(s.sanctuaryLevel) && s.sanctuaryLevel>=1 && s.sanctuaryLevel<=5 && Number.isSafeInteger(s.lastAudienceDay) && s.lastAudienceDay >= 0 && record(s.factionStanding) &&
    Object.entries(s.factionStanding).every(([id,n])=>soulFactions.includes(id) && Number.isInteger(n) && n>=0 && n<=100) && unique(s.milestones,new Set(['prologue','conquest'])) &&
    Array.isArray(s.receipts) && s.receipts.every(r=>record(r) && typeof r.id==='string' && typeof r.fingerprint==='string' &&
      (r.feedback===undefined || record(r.feedback))) &&
    unique(s.analyzed, signatures) && record(s.quality) && Object.entries(s.quality).every(([k,n])=>signatures.has(k) && Number.isInteger(n) && n>=1 && n<=6) &&
    (s.ritual === null || record(s.ritual) && ['configure','stabilize','pact','analyze-mutation','treat'].includes(s.ritual.mode) &&
      Array.isArray(s.assimilated) && unique(s.ritual.ids,new Set(s.assimilated)) && Number.isSafeInteger(s.ritual.due) && s.ritual.due>=0 &&
      typeof s.ritual.attending==='boolean' && (s.ritual.target===null || mutations.some(m=>m.id===s.ritual!.target)) && s.operation===null) &&
    (s.analysis === null || record(s.analysis) && signatures.has(s.analysis.signature) && Number.isSafeInteger(s.analysis.due) && s.analysis.due>=0) &&
    Number.isInteger(s.chapter) && s.chapter >= 1 && s.chapter <= 4 && record(s.instanceMastery) &&
    Object.entries(s.instanceMastery).every(([k,n])=> signatures.has(k) && Number.isSafeInteger(n) && n>=0) &&
    (s.pactUntil === null || Number.isSafeInteger(s.pactUntil) && s.pactUntil >= 0) &&
    (s.debt === null || record(s.debt) && Number.isSafeInteger(s.debt.nextLoss) && s.debt.nextLoss >= 0) &&
    unique(s.mutations, new Set(mutations.map(m=>m.id))) && unique(s.knownMutations,new Set(s.mutations)) &&
    unique(s.hybridsSeen,new Set(hybrids.map(h=>h.id))) && (s.title === null || s.hybridsSeen.includes(s.title)) &&
    Number.isSafeInteger(s.seed) && s.seed >= 0 && s.seed <= 0xffffffff && typeof s.report === 'string' &&
    unique(s.fragments, signatures) &&
    (s.operation === null || (record(s.operation) && (s.operation.kind === 'assimilate' ? s.fragments.includes(s.operation.signature) : s.operation.kind === 'evolve' && Array.isArray(s.assimilated) && s.assimilated.includes(s.operation.signature)) &&
      typeof s.operation.attending === 'boolean' && Number.isSafeInteger(s.operation.due) && s.operation.due >= 0 &&
      Number.isInteger(s.operation.roll) && s.operation.roll >= 0 && s.operation.roll < 100 &&
      Number.isInteger(s.operation.score) && s.operation.score >= 5 && s.operation.score <= 98)) &&
    unique(s.assimilated, signatures) && unique(s.active, new Set(s.assimilated)) && s.fragments.every(id=>!s.assimilated.includes(id)) &&
    (s.origin === null ? s.assimilated.length === 0 : s.assimilated.includes(s.origin)) &&
    points(s.mastery) && points(s.specialization) && unique(s.learned, powers) && record(s.partial) && Object.entries(s.partial).every(([k,n])=>signatures.has(k) && Number.isInteger(n) && n>=0 && n<=3) && unique(s.prepared, new Set(availablePowers(s).map(p => p.id))) &&
    Object.entries(slotLimits).every(([context,limit])=>s.prepared.filter(id=>powerContext(id)===context).length<=limit) &&
    unique(s.trapPrepared,new Set(availablePowers(s).filter(p=>fitsTrap(p.id)).map(p=>p.id))) && s.trapPrepared.length<=slotLimits.trap &&
    validContracts(s.contracts) && Number.isSafeInteger(s.resonanceResource) && s.resonanceResource >= 0 &&
    record(s.recoveryMinutes) && Object.values(s.recoveryMinutes).every(n => Number.isSafeInteger(n) && n >= 0) &&
    Number.isInteger(s.coherence) && s.coherence >= 0 && s.coherence <= 100 &&
    record(s.presets) && Object.values(s.presets).every(ids => unique(ids, new Set(s.assimilated)));
}
