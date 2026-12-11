import type { SoulState } from './architecture.js';

export const mutations = [
  {id:'crystal-blood', title:'Sang cristallisé', permanent:true},
  {id:'frost-scales', title:'Écailles de givre', permanent:false},
  {id:'parasite-memory', title:'Mémoire parasite', permanent:false},
  {id:'neural-circuit', title:'Circuit nerveux', permanent:true},
  {id:'void-anchor', title:'Ancrage du Vide', permanent:true},
  {id:'hydra-eyes', title:'Pupilles d’Hydra', permanent:false},
];

export type MutationSource = 'assimilation' | 'evolution' | 'fragmentation' | 'pact';
export interface MutationRecord {
  id: string;
  source: MutationSource;
  acquired: number;
  expires: number | null;
  removed: number | null;
}

export function acquireMutation(soul: SoulState,id: string,source: MutationSource,minute: number) {
  if (soul.mutations.includes(id)) return;
  soul.mutations.push(id);
  soul.mutationHistory.push({id,source,acquired:minute,expires:id==='parasite-memory'?minute+1440:null,removed:null});
}
export function removeMutation(soul: SoulState,id: string,minute: number) {
  soul.mutations=soul.mutations.filter(active=>active!==id);
  soul.knownMutations=soul.knownMutations.filter(known=>known!==id);
  const record=soul.mutationHistory.find(entry=>entry.id===id && entry.removed===null);
  if (record) record.removed=minute;
}
export function expireMutations(soul: SoulState,minute: number) {
  for (const entry of soul.mutationHistory) {
    if (entry.removed===null && entry.expires!==null && entry.expires<=minute) removeMutation(soul,entry.id,entry.expires);
  }
}
