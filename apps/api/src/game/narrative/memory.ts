import type { NarrativeMemoryEntry, Scalar } from './types.js';
import {
  getLastMinute,
  getNarrativeMemory,
  nextMemorySequence,
  recordNarrativeMemory,
} from './state.js';

export type NarrativeMemoryInput = Omit<NarrativeMemoryEntry, 'id' | 'minute'> & {
  id?: string;
  minute?: number;
};

export function rememberNarrative(input: NarrativeMemoryInput): NarrativeMemoryEntry {
  const id = input.id ?? `memory:${nextMemorySequence()}`;
  return recordNarrativeMemory({
    ...input,
    id,
    minute: input.minute ?? getLastMinute(),
    participants: [...input.participants],
    facts: input.facts.map((fact) => ({ ...fact })),
  });
}

export function confirmNarrativeMemoryFact(
  entryId: string,
  key: string,
  value?: Scalar,
): NarrativeMemoryEntry {
  const entry = getNarrativeMemory(entryId);
  if (!entry) throw new Error(`Mémoire narrative inconnue : ${entryId}.`);
  if (!entry.facts.some((fact) => fact.key === key)) {
    throw new Error(`Fait de mémoire narrative inconnu : ${key}.`);
  }
  return recordNarrativeMemory({
    ...entry,
    facts: entry.facts.map((fact) => fact.key === key
      ? { ...fact, confirmed: true, value: value === undefined ? fact.value : value }
      : fact),
  });
}
