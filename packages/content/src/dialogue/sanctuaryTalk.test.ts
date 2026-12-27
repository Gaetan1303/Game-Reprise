import { describe, expect, it } from 'vitest';
import { stablePick, stableRoll } from './stableRoll.js';
import {
  SANCTUARY_EXCHANGES, SISTER_SPEAKER, SOUL_REPORT_SCENES, classifySoulReport, coherenceBand, pickSanctuaryExchange,
  sanctuaryScene, type SanctuaryScene,
} from './sanctuaryTalk.js';

const SCENES: SanctuaryScene[] = [
  'enter-first', 'enter', 'waiting', 'fragmented', 'configure', 'configure-failed', 'ritual', 'analyze', 'evolve',
  'assimilate-success', 'assimilate-partial', 'assimilate-incomplete', 'reset-talent',
];
/** Identités privées : la Sœur ne nomme ni parenté ni nom (voir docs/implementation/PROLOGUE-IMPLEMENTATION.md). */
const FORBIDDEN = /\b(fr[èe]re|s[œo]eur|ryo|souverain|ma famille|notre famille)\b/i;

describe('stableRoll et stablePick', () => {
  it('sont déterministes et dans [0, 1)', () => {
    expect(stableRoll('a', 1)).toBe(stableRoll('a', 1));
    expect(stableRoll('a', 1)).not.toBe(stableRoll('a', 2));
    for (let i = 0; i < 500; i += 1) {
      const roll = stableRoll('x', i);
      expect(roll).toBeGreaterThanOrEqual(0);
      expect(roll).toBeLessThan(1);
    }
  });

  it('se répartissent à peu près uniformément', () => {
    const rolls = Array.from({ length: 2000 }, (_, i) => stableRoll('u', i));
    const mean = rolls.reduce((sum, value) => sum + value, 0) / rolls.length;
    expect(mean).toBeGreaterThan(0.45);
    expect(mean).toBeLessThan(0.55);
    const buckets = [0, 0, 0, 0];
    for (const roll of rolls) buckets[Math.floor(roll * 4)] += 1;
    for (const count of buckets) expect(count).toBeGreaterThan(400);
  });

  it('stablePick retourne undefined pour une liste vide et un élément valide sinon', () => {
    expect(stablePick([], 'x')).toBeUndefined();
    const items = ['a', 'b', 'c'];
    const picked = new Set(Array.from({ length: 60 }, (_, i) => stablePick(items, i)));
    expect([...picked].sort()).toEqual(items);
  });
});

describe('classification des rapports du Sanctuaire', () => {
  it.each([
    ['Reconfiguration interrompue : le pacte a expiré.', 'configure-failed'],
    ['Reconfiguration accomplie · Retirés du grimoire : Voile.', 'configure'],
    ['Reconfiguration accomplie.', 'configure'],
    ['Rituel accompli.', 'ritual'],
    ['Analyse terminée · Ombre du seuil', 'analyze'],
    ['Évolution accomplie · Ombre du seuil', 'evolve'],
    ['Assimilation réussie · Ombre du seuil', 'assimilate-success'],
    ['Assimilation partielle · Ombre du seuil', 'assimilate-partial'],
    ['Assimilation incomplète · fragment conservé, cohérence 20/100.', 'assimilate-incomplete'],
    ['Talents réinitialisés · 3 points rendus', 'reset-talent'],
  ])('« %s » → %s', (report, scene) => {
    expect(classifySoulReport(report)).toBe(scene);
  });

  it('ne reconnaît ni un rapport vide ni un texte inconnu', () => {
    expect(classifySoulReport('')).toBeNull();
    expect(classifySoulReport('Quelque chose d’autre')).toBeNull();
  });

  it('a un préfixe unique par scène et aucun préfixe qui en masque un autre', () => {
    for (const [prefix] of SOUL_REPORT_SCENES) {
      expect(classifySoulReport(`${prefix} · test`), prefix).toBe(SOUL_REPORT_SCENES.find(([p]) => prefix.startsWith(p))![1]);
    }
    const prefixes = SOUL_REPORT_SCENES.map(([prefix]) => prefix);
    expect(new Set(prefixes).size).toBe(prefixes.length);
  });
});

describe('scène du Sanctuaire', () => {
  const calm = { report: '', fragmented: false, busy: false, untouched: false };

  it('applique la priorité : fragmentation, attente, rapport, visite', () => {
    expect(sanctuaryScene({ ...calm, fragmented: true, busy: true, report: 'Rituel accompli.' })).toBe('fragmented');
    expect(sanctuaryScene({ ...calm, busy: true, report: 'Rituel accompli.' })).toBe('waiting');
    expect(sanctuaryScene({ ...calm, report: 'Rituel accompli.' })).toBe('ritual');
    expect(sanctuaryScene({ ...calm, untouched: true })).toBe('enter-first');
    expect(sanctuaryScene(calm)).toBe('enter');
    expect(sanctuaryScene({ ...calm, report: 'texte inconnu' })).toBe('enter');
  });

  it('découpe la cohérence en trois bandes', () => {
    expect([0, 39, 40, 79, 80, 100].map(coherenceBand)).toEqual(['low', 'low', 'mid', 'mid', 'high', 'high']);
  });
});

describe('échanges du héros et de la Sœur', () => {
  it('ont des identifiants uniques et du texte renseigné', () => {
    const ids = SANCTUARY_EXCHANGES.map((exchange) => exchange.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const exchange of SANCTUARY_EXCHANGES) {
      expect(exchange.hero.trim(), exchange.id).not.toBe('');
      expect(exchange.hero + (exchange.sister ?? ''), exchange.id).not.toMatch(/[{}]|undefined|TODO/);
    }
  });

  it('couvrent chaque scène par au moins deux échanges dont un valable pour toute cohérence', () => {
    for (const scene of SCENES) {
      const ofScene = SANCTUARY_EXCHANGES.filter((exchange) => exchange.scene === scene);
      expect(ofScene.length, scene).toBeGreaterThanOrEqual(2);
      expect(ofScene.some((exchange) => exchange.coherence === undefined), scene).toBe(true);
    }
    for (const exchange of SANCTUARY_EXCHANGES) expect(SCENES, exchange.id).toContain(exchange.scene);
  });

  it('gardent l’identité de la Sœur privée : ni parenté, ni nom, ni passé révélé', () => {
    expect(SISTER_SPEAKER).toBe('La Sœur');
    for (const exchange of SANCTUARY_EXCHANGES) {
      expect(exchange.sister ?? '', exchange.id).not.toMatch(FORBIDDEN);
      expect(exchange.hero, exchange.id).not.toMatch(FORBIDDEN);
    }
  });

  it('font parler la Sœur entre guillemets français et le héros à la première personne', () => {
    for (const exchange of SANCTUARY_EXCHANGES) {
      if (exchange.sister !== undefined) expect(exchange.sister, exchange.id).toMatch(/^« .+ »$/);
      expect(exchange.hero, exchange.id).not.toMatch(/^«/);
    }
  });

  it('choisissent de façon stable un échange de la bonne scène', () => {
    for (const scene of SCENES) {
      for (const band of ['low', 'mid', 'high'] as const) {
        for (let seed = 0; seed < 30; seed += 1) {
          const picked = pickSanctuaryExchange(scene, band, seed)!;
          expect(picked.scene).toBe(scene);
          expect(picked.coherence === undefined || picked.coherence === band, picked.id).toBe(true);
          expect(pickSanctuaryExchange(scene, band, seed)!.id).toBe(picked.id);
        }
      }
    }
  });

  it('privilégie la bande de cohérence quand elle existe, sans exclure les échanges généraux', () => {
    const ids = new Set(Array.from({ length: 200 }, (_, seed) => pickSanctuaryExchange('assimilate-incomplete', 'low', seed)!.id));
    expect(ids.has('sanctuary-assim-fail-low')).toBe(true);
    expect([...ids].some((id) => id !== 'sanctuary-assim-fail-low')).toBe(true);
    const mid = new Set(Array.from({ length: 200 }, (_, seed) => pickSanctuaryExchange('assimilate-incomplete', 'mid', seed)!.id));
    expect(mid.has('sanctuary-assim-fail-low')).toBe(false);
  });

  it('varie selon la graine quand une scène a plusieurs échanges', () => {
    const ids = new Set(Array.from({ length: 100 }, (_, seed) => pickSanctuaryExchange('enter-first', 'mid', seed)!.id));
    expect(ids.size).toBe(3);
  });
});
