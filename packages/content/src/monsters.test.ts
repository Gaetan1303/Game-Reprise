import { describe, expect, it } from 'vitest';

import {
  calculateMonsterPowerBudget,
  MONSTER_POWER_BUDGETS,
  monsters,
} from './monsters.js';

describe('monster balance', () => {
  it('gives every monster usable combat values and evolutions', () => {
    for (const monster of monsters) {
      expect(monster.hp, monster.id).toBeGreaterThan(0);
      expect(monster.attack, monster.id).toBeGreaterThan(0);
      expect(monster.attackTicks, monster.id).toBeGreaterThanOrEqual(1);
      expect(monster.initiative, monster.id).toBeGreaterThanOrEqual(1);
      expect(monster.lustAttack, monster.id).toBeGreaterThanOrEqual(0);
      expect(monster.evolutions.length, monster.id).toBeGreaterThanOrEqual(1);
      for (const evolution of monster.evolutions) {
        expect(evolution.requiredLevel, evolution.id).toBeGreaterThanOrEqual(1);
        expect(evolution.hpBonus, evolution.id).toBeGreaterThanOrEqual(0);
        expect(evolution.attackBonus, evolution.id).toBeGreaterThanOrEqual(0);
      }
      const evolutionIds = monster.evolutions.map((evolution) => evolution.id);
      expect(new Set(evolutionIds).size, monster.id).toBe(evolutionIds.length);
    }
  });

  it('keeps lust styles threatening and evolution power within sane bounds', () => {
    for (const monster of monsters) {
      if (monster.combatStyle === 'lust') {
        expect(monster.lustAttack, monster.id).toBeGreaterThan(0);
      }
      for (const evolution of monster.evolutions) {
        expect(evolution.hpBonus + 3 * evolution.attackBonus, evolution.id).toBeLessThanOrEqual(60);
      }
    }
  });

  it('scales monster power monotonically across evolution tiers', () => {
    for (const monster of monsters) {
      const maxPowerByLevel = new Map<number, number>();
      for (const evolution of monster.evolutions) {
        const power = evolution.hpBonus + evolution.attackBonus;
        expect(power, `${monster.id}: ${evolution.id}`).toBeGreaterThan(0);
        maxPowerByLevel.set(
          evolution.requiredLevel,
          Math.max(maxPowerByLevel.get(evolution.requiredLevel) ?? 0, power),
        );
      }
      const levels = [...maxPowerByLevel.keys()].sort((left, right) => left - right);
      for (let index = 1; index < levels.length; index += 1) {
        expect(
          maxPowerByLevel.get(levels[index]!),
          `${monster.id}: level ${levels[index]}`,
        ).toBeGreaterThanOrEqual(maxPowerByLevel.get(levels[index - 1]!)!);
      }
    }
  });

  it('keeps base monsters within the documented tier budget, including non-HP pressure', () => {
    const target = MONSTER_POWER_BUDGETS[1]!.target;
    for (const monster of monsters) {
      const { power } = monster;
      expect(power.tier, monster.id).toBe(1);
      expect(power.defense, monster.id).toBeGreaterThanOrEqual(0);
      expect(Object.values(power.resistances).every((value) => value >= 0 && value <= 100))
        .toBe(true);
      for (const component of [
        power.control,
        power.alterations,
        power.triggers,
        power.conditions,
        power.special,
      ]) {
        expect(component, monster.id).toBeGreaterThanOrEqual(0);
      }
      const budget = calculateMonsterPowerBudget(monster);
      expect(budget, monster.id).toBeGreaterThanOrEqual(target * (1 - MONSTER_POWER_BUDGETS[1]!.tolerance));
      expect(budget, monster.id).toBeLessThanOrEqual(target * (1 + MONSTER_POWER_BUDGETS[1]!.tolerance));
    }
  });

  it('makes each evolution increase its explicit power budget', () => {
    for (const monster of monsters) {
      const base = calculateMonsterPowerBudget(monster);
      for (const evolution of monster.evolutions) {
        expect(calculateMonsterPowerBudget(monster, evolution), evolution.id)
          .toBeGreaterThan(base);
        expect(calculateMonsterPowerBudget(monster, evolution), evolution.id)
          .toBeLessThan(base * 1.5);
      }
    }
  });
});
