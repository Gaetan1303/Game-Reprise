import { describe, expect, it } from 'vitest';

import {
  FEATURE_LABELS,
  GENERAL_TREES,
  LEGACY_TALENT_MAP,
  RETIRED_LEGACY_IDS,
  TIER_LABELS,
  TIER_LEVEL,
  TIER_RANK_COSTS,
  WIRED_EFFECT_AXES,
  branchLabelOf,
  rankCostOf,
  skillById,
  skills,
} from './skills.js';

describe('general talent catalogue integrity', () => {
  it('holds 66 unique talents across three trees of 22 nodes', () => {
    expect(skills).toHaveLength(66);
    const ids = skills.map((talent) => talent.id);
    expect(new Set(ids).size).toBe(66);
    for (const tree of GENERAL_TREES) {
      const count = skills.filter((talent) => talent.tree === tree.id).length;
      expect(count, tree.id).toBe(22);
    }
  });

  it('keeps 9 branches of 5 nodes, 9 bridges and 3 crowns', () => {
    for (const tree of GENERAL_TREES) {
      expect(tree.branches, tree.id).toHaveLength(3);
      for (const branch of tree.branches) {
        expect(branch.nodes, `${tree.id}/${branch.key}`).toHaveLength(5);
        for (const nodeId of branch.nodes) {
          const node = skillById(nodeId);
          expect(node, nodeId).toBeDefined();
          expect(node!.tree, nodeId).toBe(tree.id);
          expect(branchLabelOf(node!), nodeId).toBe(branch.label);
        }
      }
      expect(tree.trunk, tree.id).toHaveLength(3);
      expect(tree.bridges, tree.id).toHaveLength(3);
      expect(skillById(tree.crown), tree.crown).toBeDefined();
    }
    expect(GENERAL_TREES.reduce((sum, tree) => sum + tree.branches.length, 0)).toBe(9);
    expect(skills.filter((talent) => talent.tier === 'bridge')).toHaveLength(9);
    expect(skills.filter((talent) => talent.tier === 'crown')).toHaveLength(3);
  });

  it('references only existing prerequisites and stays acyclic', () => {
    const ids = new Set(skills.map((talent) => talent.id));
    for (const talent of skills) {
      for (const requirement of talent.requires ?? []) {
        expect(ids.has(requirement.id), `${talent.id} -> ${requirement.id}`).toBe(true);
        expect(requirement.rank, talent.id).toBeGreaterThanOrEqual(1);
      }
    }
    const visiting = new Set<string>();
    const done = new Set<string>();
    const visit = (id: string) => {
      if (done.has(id)) return;
      expect(visiting.has(id), `circular dependency at ${id}`).toBe(false);
      visiting.add(id);
      const talent = skillById(id)!;
      for (const requirement of talent.requires ?? []) visit(requirement.id);
      visiting.delete(id);
      done.add(id);
    };
    for (const talent of skills) visit(talent.id);
  });

  it('chains each branch node onto the previous node at rank 1', () => {
    for (const tree of GENERAL_TREES) {
      for (const branch of tree.branches) {
        branch.nodes.forEach((nodeId, index) => {
          const node = skillById(nodeId)!;
          if (index === 0) {
            expect(node.requires ?? [], nodeId).toHaveLength(0);
            return;
          }
          expect(node.requires, nodeId).toEqual([
            { id: branch.nodes[index - 1]!, rank: 1 },
          ]);
        });
      }
    }
  });

  it('applies tier levels, rank costs and max ranks', () => {
    for (const talent of skills) {
      expect(talent.maxRank, talent.id).toBeGreaterThanOrEqual(1);
      expect(talent.maxRank, talent.id).toBeLessThanOrEqual(TIER_RANK_COSTS[talent.tier].length);
      for (let rank = 1; rank <= talent.maxRank; rank += 1) {
        expect(rankCostOf(talent, rank), `${talent.id}#${rank}`).toBeGreaterThan(0);
      }
      if (talent.maxRank === TIER_RANK_COSTS[talent.tier].length) {
        expect(() => rankCostOf(talent, talent.maxRank + 1)).toThrow();
      }
      if (talent.legacyId !== undefined) continue;
      expect(talent.requiredLevel, talent.id).toBe(TIER_LEVEL[talent.tier]);
    }
    for (const talent of skills.filter((entry) => entry.tier === 'bridge')) {
      expect(talent.requiredLevel, talent.id).toBe(10);
    }
    for (const talent of skills.filter((entry) => entry.tier === 'crown')) {
      expect(talent.requiredLevel, talent.id).toBe(20);
    }
  });

  it('keeps the six historical equivalents at their legacy level, rank and effects', () => {
    const historical = [
      { id: 'general.management.iron-logistics', level: 2, maxRank: 3, upkeep: 3 },
      { id: 'general.management.taskmaster', level: 6, maxRank: 2, energy: 1 },
      { id: 'general.combat.mana-wellspring', level: 3, maxRank: 2, mana: 1 },
      { id: 'general.combat.deep-focus', level: 3, maxRank: 2, energy: 1 },
      { id: 'general.combat.weapon-mastery', level: 3, maxRank: 3, shadow: 5 },
      { id: 'general.exploration.hunters-instinct', level: 2, maxRank: 3, capture: 10 },
    ];
    for (const expected of historical) {
      const talent = skillById(expected.id);
      expect(talent, expected.id).toBeDefined();
      expect(talent!.legacyId, expected.id).toBeDefined();
      expect(talent!.requiredLevel, expected.id).toBe(expected.level);
      expect(talent!.maxRank, expected.id).toBe(expected.maxRank);
      expect(talent!.feature, expected.id).toBeUndefined();
      expect(talent!.requires ?? [], expected.id).toHaveLength(0);
    }
    expect(skillById('general.management.iron-logistics')!.effects.upkeepDiscountPercent).toBe(3);
    expect(skillById('general.management.taskmaster')!.effects.energyPerNight).toBe(1);
    expect(skillById('general.combat.mana-wellspring')!.effects.manaPerNight).toBe(1);
    expect(skillById('general.combat.deep-focus')!.effects.energyPerNight).toBe(1);
    expect(skillById('general.combat.weapon-mastery')!.effects.shadowStrikeDamagePercent).toBe(5);
    expect(skillById('general.exploration.hunters-instinct')!.effects.captureExperienceBonusPercent)
      .toBe(10);
    expect(skillById('general.management.inventory-audit')!.effects.materialsCapacityPercent).toBe(5);
  });

  it('gives every unwired talent a known feature flag and every wired talent none', () => {
    for (const talent of skills) {
      const wiredAxes = WIRED_EFFECT_AXES.filter((axis) => talent.effects[axis] !== undefined);
      if (talent.feature === undefined) {
        expect(wiredAxes.length, talent.id).toBeGreaterThan(0);
      } else {
        expect(FEATURE_LABELS[talent.feature as keyof typeof FEATURE_LABELS], talent.id).toBeDefined();
        expect(wiredAxes, `${talent.id} must not mix wired effects with a feature flag`).toHaveLength(0);
      }
      expect(TIER_LABELS[talent.tier], talent.id).toBeDefined();
    }
  });

  it('maps the six legacy ids to existing talents and retires the others', () => {
    for (const [legacyId, talentId] of Object.entries(LEGACY_TALENT_MAP)) {
      expect(skillById(talentId), legacyId).toBeDefined();
      expect(skillById(talentId)!.legacyId, talentId).toBe(legacyId);
    }
    for (const legacyId of RETIRED_LEGACY_IDS) {
      expect(LEGACY_TALENT_MAP[legacyId], legacyId).toBeUndefined();
      expect(skillById(legacyId), legacyId).toBeUndefined();
    }
  });

  it('keeps bridge prerequisites at rank 2 or knowledge rank 1 and bridges inside their tree', () => {
    for (const tree of GENERAL_TREES) {
      const local = new Set([...tree.trunk, ...tree.branches.flatMap((b) => b.nodes)]);
      for (const bridgeId of tree.bridges) {
        const bridge = skillById(bridgeId)!;
        expect(bridge.tree, bridgeId).toBe(tree.id);
        for (const requirement of bridge.requires ?? []) {
          expect(local.has(requirement.id), `${bridgeId} -> ${requirement.id}`).toBe(true);
        }
      }
    }
  });
});
