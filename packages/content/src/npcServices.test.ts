import { describe, expect, it } from 'vitest';
import {
  NPC_DEFINITIONS,
  NPC_SERVICE_REGISTRY,
  npcServiceDef,
  npcServiceMinutes,
  type NpcServiceId,
} from '../src/index.js';

describe('registre des services PNJ', () => {
  it('couvre tous les services référencés par le catalogue avec libellé et durée', () => {
    const referenced = new Set<NpcServiceId>();
    for (const npc of NPC_DEFINITIONS) {
      for (const service of npc.services ?? []) referenced.add(service);
    }
    for (const service of referenced) {
      const def = NPC_SERVICE_REGISTRY[service];
      expect(def, `service manquant au registre : ${service}`).toBeDefined();
      expect(def.label.length).toBeGreaterThan(0);
      expect(def.minutes).toBeGreaterThan(0);
    }
  });

  it('conserve les durées historiques et les libellés uniques', () => {
    expect(npcServiceMinutes('purify')).toBe(60);
    expect(npcServiceMinutes('rumor')).toBe(30);
    const labels = Object.values(NPC_SERVICE_REGISTRY).map((def) => def.label);
    expect(new Set(labels).size).toBe(labels.length);
  });

  it('porteur du coût unique du renseignement', () => {
    expect(npcServiceDef('sell-information').costGold).toBe(10);
  });
});
