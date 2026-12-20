import { describe, expect, it } from 'vitest';
import type { InfiltrationAction } from '../src/bond.js';
import {
  INFILTRATION_APPROACH,
  INFILTRATION_OUTCOME,
  INFILTRATION_TENSION,
  TENSION_BANDS,
  infiltrationScene,
  tensionBandOf,
} from '../src/npc/infiltrationLines.js';

const ACTIONS: readonly InfiltrationAction[] = ['trap', 'charm-guard', 'delay-patrol', 'open-gate'];

function allLines(): string[] {
  return [
    ...ACTIONS.flatMap((action) => INFILTRATION_APPROACH[action]),
    ...ACTIONS.flatMap((action) => (['success', 'blown'] as const).flatMap((outcome) =>
      [...INFILTRATION_OUTCOME[action][outcome].absent, ...INFILTRATION_OUTCOME[action][outcome].present])),
    ...Object.values(INFILTRATION_TENSION).flat(),
  ];
}

describe('catalogue de répliques d’infiltration', () => {
  it('couvre chaque action × issue × présence du détenteur avec au moins deux variantes', () => {
    for (const action of ACTIONS) {
      expect(INFILTRATION_APPROACH[action].length, `${action} approche`).toBeGreaterThanOrEqual(2);
      for (const outcome of ['success', 'blown'] as const) {
        const pools = INFILTRATION_OUTCOME[action][outcome];
        expect(pools.absent.length, `${action}/${outcome}/absent`).toBeGreaterThanOrEqual(2);
        expect(pools.present.length, `${action}/${outcome}/présent`).toBeGreaterThanOrEqual(2);
      }
    }
    for (const band of ['calm', 'tense', 'edge'] as const) {
      expect(INFILTRATION_TENSION[band].length, band).toBeGreaterThanOrEqual(2);
    }
  });

  it('n’a aucune ligne vide, dupliquée ou avec un marqueur non résolu', () => {
    const lines = allLines();
    expect(lines.length).toBe(46);
    expect(new Set(lines).size).toBe(lines.length);
    for (const line of lines) {
      expect(line.trim().length, line).toBeGreaterThan(20);
      expect(line, line).not.toMatch(/[{}]|undefined|TODO/);
      expect(/[.!?»…]$/.test(line), line).toBe(true);
    }
  });

  it('distingue les lignes avec et sans détenteur : aucune ligne commune entre les deux jeux', () => {
    for (const action of ACTIONS) {
      for (const outcome of ['success', 'blown'] as const) {
        const { absent, present } = INFILTRATION_OUTCOME[action][outcome];
        expect(absent.filter((line) => present.includes(line))).toEqual([]);
      }
    }
  });

  it('ne genre jamais le détenteur : aucun pronom sujet dans les lignes « détenteur présent »', () => {
    for (const action of ACTIONS) {
      for (const outcome of ['success', 'blown'] as const) {
        for (const line of INFILTRATION_OUTCOME[action][outcome].present) {
          expect(line, line).not.toMatch(/\b(il|elle|ils|elles|lui)\b/i);
        }
      }
    }
  });

  it('choisit la bande de tension selon la suspicion', () => {
    expect(tensionBandOf(0)).toBe('calm');
    expect(tensionBandOf(TENSION_BANDS.tenseFrom - 1)).toBe('calm');
    expect(tensionBandOf(TENSION_BANDS.tenseFrom)).toBe('tense');
    expect(tensionBandOf(TENSION_BANDS.edgeFrom - 1)).toBe('tense');
    expect(tensionBandOf(TENSION_BANDS.edgeFrom)).toBe('edge');
    expect(tensionBandOf(99)).toBe('edge');
  });
});

describe('infiltrationScene', () => {
  const base = { holderPresent: false, suspicion: 15, roll: 0 } as const;

  it('réussite : approche, issue de l’action, puis tension', () => {
    const scene = infiltrationScene({ ...base, action: 'charm-guard', outcome: 'success' });
    expect(scene).toHaveLength(3);
    expect(INFILTRATION_APPROACH['charm-guard']).toContain(scene[0]);
    expect(INFILTRATION_OUTCOME['charm-guard'].success.absent).toContain(scene[1]);
    expect(INFILTRATION_TENSION.calm).toContain(scene[2]);
  });

  it('grillé : pas de ligne de tension, issue du jeu « blown »', () => {
    const scene = infiltrationScene({ ...base, action: 'open-gate', outcome: 'blown', suspicion: 100 });
    expect(scene).toHaveLength(2);
    expect(INFILTRATION_OUTCOME['open-gate'].blown.absent).toContain(scene[1]);
  });

  it('détenteur présent : issue tirée dans le jeu « présent »', () => {
    const scene = infiltrationScene({ ...base, action: 'delay-patrol', outcome: 'success', holderPresent: true, suspicion: 25 });
    expect(INFILTRATION_OUTCOME['delay-patrol'].success.present).toContain(scene[1]);
  });

  it('la tension suit la suspicion restante', () => {
    const tense = infiltrationScene({ ...base, action: 'trap', outcome: 'success', suspicion: 55 });
    const edge = infiltrationScene({ ...base, action: 'trap', outcome: 'success', suspicion: 90 });
    expect(INFILTRATION_TENSION.tense).toContain(tense[2]);
    expect(INFILTRATION_TENSION.edge).toContain(edge[2]);
  });

  it('est déterministe et fait varier les lignes avec le tirage', () => {
    const options = { ...base, action: 'trap', outcome: 'success' } as const;
    expect(infiltrationScene({ ...options, roll: 0.42 })).toEqual(infiltrationScene({ ...options, roll: 0.42 }));
    const seen = new Set<string>();
    for (let i = 0; i < 100; i += 1) seen.add(infiltrationScene({ ...options, roll: i / 100 }).join('|'));
    expect(seen.size).toBeGreaterThan(2);
  });

  it('tolère un tirage hors bornes ou non fini sans lever', () => {
    for (const roll of [-1, 1, 7.3, Number.NaN, Number.POSITIVE_INFINITY]) {
      const scene = infiltrationScene({ ...base, action: 'trap', outcome: 'success', roll });
      expect(scene.every((line) => line.length > 0)).toBe(true);
    }
  });
});
