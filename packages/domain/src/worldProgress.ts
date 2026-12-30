export interface WorldProgress {
  version: 1;
  position: string;
  visited: string[];
  district: string;
  service: string | null;
  knownNpcs: Record<string, string>;
  investigation: { stage: 'unknown' | 'discovered' | 'active' | 'confirmed' | 'resolved'; observed: boolean; interviewed: boolean };
  guild: { status: 'unknown' | 'introduced' | 'member'; contracts: Record<string, 'active' | 'ready' | 'claimed'>; renown: number;
    /** Contrats de capture résolus : contractId → monsterId capturé vivant. */
    captures?: Record<string, string> };
  legacyReturn?: true;
  travel: { id: string; to: string; narrativeCorrelationId?: string } | null;
  /**
   * Capture en transit : monstre capturé vivant pas encore déposé au donjon
   * (conservé jusqu’au retour à Helliyard, puis versé dans monsterReserve).
   */
  capturedMonster?: { monsterId: string; contractId: string; method?: 'capture' | 'pact'; pact?: import('./models.js').MonsterPact } | null;
}

export function createWorldProgress(position = 'helliyard'): WorldProgress {
  return {
    version: 1,
    position,
    visited: [...new Set(['helliyard', position])],
    district: 'city-gate',
    service: null,
    knownNpcs: {},
    investigation: { stage: 'unknown', observed: false, interviewed: false },
    guild: { status: 'unknown', contracts: {}, renown: 0 },
    travel: null,
  };
}
