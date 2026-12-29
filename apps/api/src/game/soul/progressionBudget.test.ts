/**
 * PROG-01 — registre chiffré des points PG (points généraux, `player.skillPoints`) et
 * PS (points de spécialisation de voie, `soul.specialization[voie]`).
 * Ces tests ancrent docs/PROGRESSION.md dans le code réel : si un budget change, ils
 * échouent et obligent à mettre le registre à jour (aucun dépassement inexpliqué).
 */
import { describe, expect, it } from 'vitest';
import { skills, rankCostOf } from '../../../../../packages/content/src/skills.js';
import { soulPaths, soulPowers } from '../../../../../packages/content/src/soul.js';
import {
  SIN_CROSSOVER_PG_REWARD,
  SIN_CROWN_PG_REWARD,
  SIN_IDS,
  SIN_QUEST_IV_PG_REWARD,
  SIN_RANK_PG_COST,
  SIN_TIER_PG_REWARDS,
  sinCrossovers,
  sinTalentPgCost,
  sinTalents,
} from '../../../../../packages/content/src/sins.js';
import { createGameState } from '../state/factory.js';
import { SKILL_POINTS_PER_LEVEL, STAT_POINTS_PER_LEVEL } from '../state/definitions.js';
import { addPlayerExperience } from '../systems/hero.js';
import { grantTaint, learnSinCrossover, sinCrossoverBlockers } from '../sins/engine.js';
import { gainMastery, levelCap } from './architecture.js';
import { rankCosts } from './progression.js';

const CHAPTERS = [1, 2, 3, 4] as const;

describe('PG — sources réellement accordées par le code', () => {
  it('niveaux : 2 PG par niveau, jusqu’au plafond du chapitre (10 + 10 × chapitre)', () => {
    expect(SKILL_POINTS_PER_LEVEL).toBe(2);
    expect(STAT_POINTS_PER_LEVEL).toBe(2);
    expect(CHAPTERS.map((chapter) => levelCap(1, chapter))).toEqual([20, 30, 40, 50]);
    // Niveaux gagnés de 1 au plafond du chapitre 4 : 49 × 2 = 98 PG.
    const state = createGameState();
    state.player.soul.chapter = 4;
    const before = state.player.skillPoints;
    addPlayerExperience(state, 1_000_000);
    expect(state.player.level).toBe(50);
    expect(state.player.skillPoints - before).toBe(98);
    // L'expérience excédentaire ne produit plus de PG : le plafond borne la source.
    addPlayerExperience(state, 1_000_000);
    expect(state.player.skillPoints - before).toBe(98);
  });

  it('péchés : paliers I–III = 2 PG chacun, une seule fois par péché (42 PG au total)', () => {
    const state = createGameState();
    state.player.level = 16;
    const before = state.player.skillPoints;
    for (const sinId of SIN_IDS) {
      for (let day = 1; day <= 40; day += 1) {
        state.day = day;
        grantTaint(state, sinId, 12, `${sinId}-${day}`);
      }
    }
    expect(SIN_IDS).toHaveLength(7);
    const perSin = SIN_TIER_PG_REWARDS[1] + SIN_TIER_PG_REWARDS[2] + SIN_TIER_PG_REWARDS[3];
    expect(perSin).toBe(6);
    expect(state.player.skillPoints - before).toBe(SIN_IDS.length * perSin);
    // Rejouer les mêmes actes ne recrée aucun point.
    const afterFirst = state.player.skillPoints;
    for (const sinId of SIN_IDS) grantTaint(state, sinId, 12, `${sinId}-replay`);
    expect(state.player.skillPoints).toBe(afterFirst);
  });

  it('écart connu : les autres quêtes IV, couronnes et croisements restent verrouillés', () => {
    const declared = SIN_IDS.length * (SIN_QUEST_IV_PG_REWARD + SIN_CROWN_PG_REWARD)
      + sinCrossovers.length * SIN_CROSSOVER_PG_REWARD;
    expect(declared).toBe(53);
    // La quête d’avarice est l’exception câblée par Tsunade ; les autres récompenses restent réservées.
    // Les croisements restent verrouillés tant que leur système est absent.
    expect(sinCrossovers.every((crossover) => crossover.featureFlag !== undefined)).toBe(true);
    const state = createGameState();
    state.player.skillPoints = 10;
    const [crossover] = sinCrossovers;
    expect(sinCrossoverBlockers(state, crossover!.id)[0]).toMatch(/Système requis indisponible/);
    expect(() => learnSinCrossover(state, crossover!.id)).toThrow(/Système requis indisponible/);
    expect(state.player.skillPoints).toBe(10);
    // Tous les couronnements ont un flag ; seule la couronne d’avarice a une quête reliée.
    const crown = sinTalents.filter((talent) => talent.branchId === 'crown');
    expect(crown.length).toBeGreaterThan(0);
    expect(crown.every((talent) => talent.featureFlag !== undefined)).toBe(true);
  });

  it('plafond de PG atteignable aujourd’hui : 98 (niveaux) + 42 (péchés) = 140', () => {
    const levels = CHAPTERS.map((chapter) => levelCap(1, chapter)).at(-1)! - 1;
    const total = levels * SKILL_POINTS_PER_LEVEL + SIN_IDS.length * 6;
    expect(total).toBe(140);
  });
});

describe('PG — capacité de dépense', () => {
  it('talents généraux : 66 talents, 234 PG pour tout acheter', () => {
    const total = skills.reduce((sum, skill) => {
      let cost = 0;
      for (let rank = 1; rank <= skill.maxRank; rank += 1) cost += rankCostOf(skill, rank);
      return sum + cost;
    }, 0);
    expect(skills).toHaveLength(66);
    expect(total).toBe(234);
  });

  it('talents de péché : 42 talents, 84 PG au total dont 30 PG (15 talents) réellement ouverts', () => {
    let total = 0;
    let open = 0;
    let openCount = 0;
    for (const talent of sinTalents) {
      let cost = 0;
      for (let rank = 1; rank <= talent.maxRank; rank += 1) cost += sinTalentPgCost(talent, rank);
      total += cost;
      if (talent.featureFlag === undefined) {
        open += cost;
        openCount += 1;
      }
    }
    expect(sinTalents).toHaveLength(42);
    expect({ total, open, openCount }).toEqual({ total: 84, open: 30, openCount: 15 });
    expect(SIN_RANK_PG_COST.crossover).toBe(2);
  });

  it('pouvoirs de voie : rangs II à V coûtent PG + PS', () => {
    const totals = soulPowers.reduce((sum, power) => {
      const cost = (rankCosts as Record<string, { pg: number; ps: number }>)[power.rank];
      return cost === undefined ? sum : { pg: sum.pg + cost.pg, ps: sum.ps + cost.ps };
    }, { pg: 0, ps: 0 });
    expect(soulPowers).toHaveLength(52);
    expect(totals).toEqual({ pg: 60, ps: 76 });
  });
});

describe('PS — source unique : la maîtrise de voie', () => {
  it('une voie donne 25 PS au total, aux seuils de maîtrise 100 → 2500, sans doublon', () => {
    const state = createGameState();
    const soul = state.player.soul;
    gainMastery(soul, 'blood', 2_500);
    expect(soul.specialization.blood).toBe(25);
    gainMastery(soul, 'blood', 500);
    expect(soul.specialization.blood).toBe(25);
    expect(soulPaths).toHaveLength(8);
    // Maximum théorique sur les 8 voies : 200 PS ; aucun PS de chapitre n'existe dans le code.
    expect(soulPaths.length * 25).toBe(200);
  });

  it('les seuils sont franchis une seule fois même par petits gains répétés', () => {
    const state = createGameState();
    const soul = state.player.soul;
    for (let step = 0; step < 60; step += 1) gainMastery(soul, 'shadows', 5);
    // 300 de maîtrise : seuils 100 (2) + 200 (1) + 300 (3) = 6 PS.
    expect(soul.specialization.shadows).toBe(6);
  });
});
