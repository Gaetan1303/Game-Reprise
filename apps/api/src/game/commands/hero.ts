import type { GameState, HeroStatId } from '../state/types.js';
import {
  spellRankFor,
  talentFeatureReason,
  talentLockReason,
} from '../systems/hero.js';
import { PRIMARY_STAT_IDS, PRIMARY_STAT_CREATION_MAX } from '../../../../../packages/domain/src/stats.js';
import { rankCostOf, skillById, equipmentById, portraitById, spells } from '../../../../../packages/content/src/index.js';
import { classicSpellPreparation } from '../soul/powerRules.js';
import { heritageBonuses } from '../onboarding/heritage.js';
import { spendProgressionPoints } from '../progression/spending.js';
import { MAX_EQUIPPED_SKILLS, MAX_SPELL_RANK, SPELL_UPGRADE_COST } from '../state/definitions.js';
import {
  activeEquipmentLoadout,
  equipmentInstanceForDefinition,
  instanceById,
  type EquipmentLoadout,
} from '../../../../../packages/domain/src/equipment.js';

export function togglePreparedSpellCommand(state: GameState, payload: Readonly<Record<string, unknown>>) {
  const spellId = payload.spellId;
  if (typeof spellId !== 'string' || !spells.some(spell => spell.id === spellId)) throw new Error('Sort inconnu.');
  const { prepared, reason } = classicSpellPreparation(state, spellId);
  if (reason) throw new Error(reason);
  if (prepared) state.preparedSpellIds.delete(spellId);
  else state.preparedSpellIds.add(spellId);
  if (spellId === 'spank') {
    if (prepared) state.storyFlags.SPANK_UNPREPARED = true;
    else delete state.storyFlags.SPANK_UNPREPARED;
  }
}

export function allocateStatCommand(state: Pick<GameState, 'player' | 'day' | 'progression'>, payload: Readonly<Record<string, unknown>>) {
  const stat = payload.stat;
  if (typeof stat !== 'string' || !PRIMARY_STAT_IDS.includes(stat as HeroStatId)) {
    throw new TypeError('Choose a valid stat to improve.');
  }
  if (state.player.statPoints < 1) {
    throw new Error('No Stat Points are available. Level up to gain more.');
  }
  const statId = stat as HeroStatId;
  const permanent = state.player.heritageBonusOrigin ? heritageBonuses[state.player.heritageBonusOrigin]?.stats[statId] ?? 0 : 0;
  if (state.player.stats[statId] - permanent >= PRIMARY_STAT_CREATION_MAX && state.player.level === 1) {
    throw new Error(`Creation values cannot exceed ${PRIMARY_STAT_CREATION_MAX}.`);
  }
  spendProgressionPoints(state, {
    sourceId: statId, category: 'stat', generalPoints: 0, specializationPoints: 0, statPoints: 1, targetPathId: null,
  });
  state.player.stats[statId] += 1;
}

export function unlockSkillCommand(state: GameState, payload: Readonly<Record<string, unknown>>, actionId: string) {
  const skillId = payload.skillId;
  if (typeof skillId !== 'string' || skillById(skillId) === undefined) {
    throw new TypeError('Choose a valid skill.');
  }
  const skill = skillById(skillId)!;
  const rank = state.player.skills[skillId] ?? 0;
  if (actionId === 'unlock-skill') {
    if (rank >= 1) {
      throw new Error('This skill is already unlocked.');
    }
    const lockReason = talentLockReason(state, skill);
    if (lockReason !== null) {
      throw new Error(lockReason);
    }
    const cost = rankCostOf(skill, 1);
    if (state.player.skillPoints < cost) {
      throw new Error(`Requires ${cost} Skill Points.`);
    }
    spendProgressionPoints(state, {
      sourceId: skillId, category: 'talent', generalPoints: cost, specializationPoints: 0, statPoints: 0, targetPathId: null,
    });
    state.player.skills[skillId] = 1;
  } else {
    if (rank < 1) {
      throw new Error('Unlock this skill before improving it.');
    }
    if (rank >= skill.maxRank) {
      throw new Error('This skill already reached its maximum rank.');
    }
    const lockReason = talentLockReason(state, skill);
    if (lockReason !== null) {
      throw new Error(lockReason);
    }
    const cost = rankCostOf(skill, rank + 1);
    if (state.player.skillPoints < cost) {
      throw new Error(`Requires ${cost} Skill Points.`);
    }
    spendProgressionPoints(state, {
      sourceId: skillId, category: 'talent', generalPoints: cost, specializationPoints: 0, statPoints: 0, targetPathId: null,
    });
    state.player.skills[skillId] = rank + 1;
  }
}

export function equipSkillCommand(state: Pick<GameState, 'player'>, payload: Readonly<Record<string, unknown>>, actionId: string) {
  const skillId = payload.skillId;
  const skill = typeof skillId === 'string' ? skillById(skillId) : undefined;
  if (typeof skillId !== 'string' || skill === undefined || (state.player.skills[skillId] ?? 0) < 1) {
    throw new Error('Only unlocked skills can be equipped.');
  }
  const featureReason = talentFeatureReason(skill);
  if (featureReason !== null) {
    throw new Error(featureReason);
  }
  if (actionId === 'equip-skill') {
    if (state.player.equippedSkillIds.includes(skillId)) {
      throw new Error('This skill is already equipped.');
    }
    if (state.player.equippedSkillIds.length >= MAX_EQUIPPED_SKILLS) {
      throw new Error(`Equip no more than ${MAX_EQUIPPED_SKILLS} skills.`);
    }
    state.player.equippedSkillIds.push(skillId);
  } else {
    state.player.equippedSkillIds = state.player.equippedSkillIds.filter((id) => id !== skillId);
  }
}

export function equipEquipmentCommand(state: GameState, payload: Readonly<Record<string, unknown>>, actionId: string) {
  if (state.activeRaid !== null) throw new Error('Equipment cannot change during an invasion.');
  const equipmentId = typeof payload.equipmentId === 'string' ? payload.equipmentId : undefined;
  const instanceId = typeof payload.instanceId === 'string' ? payload.instanceId : undefined;
  const item = equipmentId ? equipmentById(equipmentId) : undefined;
  const instance = instanceId
    ? instanceById(state.player.equipmentState, instanceId)
    : item ? equipmentInstanceForDefinition(state.player.equipmentState, item.id) : undefined;
  if (instance === undefined) throw new TypeError('Choose equipment owned by the hero.');
  const resolved = equipmentById(instance.definitionId);
  if (resolved === undefined) throw new Error('This equipment definition is no longer available.');
  if (instanceId !== undefined && state.player.level < resolved.requiredLevel) {
    throw new Error(`Requires level ${resolved.requiredLevel}.`);
  }
  const loadout = activeEquipmentLoadout(state.player.equipmentState);
  if (loadout === null) throw new Error('No active equipment loadout.');
  if (actionId === 'equip-equipment') {
    loadout.slots[resolved.slot] = instance.id;
    state.player.equippedEquipmentId = resolved.id;
  } else {
    const current = loadout.slots[resolved.slot];
    if (current !== instance.id) {
      throw new Error('This equipment is not currently equipped.');
    }
    delete loadout.slots[resolved.slot];
    if (state.player.equippedEquipmentId === resolved.id) state.player.equippedEquipmentId = null;
  }
}

export function equipmentLoadoutCommand(
  state: GameState,
  payload: Readonly<Record<string, unknown>>,
  actionId: string,
) {
  if (state.activeRaid !== null) throw new Error('Equipment loadouts cannot change during an invasion.');
  const equipmentState = state.player.equipmentState;
  const loadoutId = typeof payload.loadoutId === 'string' ? payload.loadoutId : undefined;
  if (actionId === 'create-equipment-loadout') {
    const name = typeof payload.name === 'string' ? payload.name.trim() : '';
    if (name.length === 0 || name.length > 24) throw new Error('Choose a loadout name between 1 and 24 characters.');
    const loadout: EquipmentLoadout = { id: `loadout-${state.nextId()}`, name, slots: {} };
    equipmentState.loadouts.push(loadout);
    return;
  }
  const loadout = loadoutId ? equipmentState.loadouts.find((entry) => entry.id === loadoutId) : undefined;
  if (loadout === undefined) throw new Error('Loadout not found.');
  if (actionId === 'rename-equipment-loadout') {
    const name = typeof payload.name === 'string' ? payload.name.trim() : '';
    if (name.length === 0 || name.length > 24) throw new Error('Choose a loadout name between 1 and 24 characters.');
    loadout.name = name;
    return;
  }
  if (actionId === 'activate-equipment-loadout') {
    for (const instanceId of Object.values(loadout.slots)) {
      const instance = instanceById(equipmentState, instanceId);
      const item = instance ? equipmentById(instance.definitionId) : undefined;
      if (item === undefined || state.player.level < item.requiredLevel) {
        throw new Error('This loadout contains unavailable equipment.');
      }
    }
    equipmentState.activeLoadoutId = loadout.id;
    state.player.equippedEquipmentId = Object.values(loadout.slots)
      .map((id) => equipmentById(instanceById(equipmentState, id)?.definitionId ?? '')?.id)
      .find((id) => id !== undefined) ?? null;
    return;
  }
  if (actionId === 'delete-equipment-loadout') {
    if (equipmentState.loadouts.length <= 1) throw new Error('Keep at least one equipment loadout.');
    if (equipmentState.activeLoadoutId === loadout.id) throw new Error('Activate another loadout before deleting this one.');
    equipmentState.loadouts = equipmentState.loadouts.filter((entry) => entry.id !== loadout.id);
  }
}

export function setPortraitCommand(state: Pick<GameState, 'player'>, payload: Readonly<Record<string, unknown>>) {
  const portraitId = payload.portraitId;
  if (typeof portraitId !== 'string' || portraitById(portraitId) === undefined) {
    throw new TypeError('Choose a valid portrait.');
  }
  state.player.portraitId = portraitId;
  state.player.customPortraitUrl = null;
}

export function upgradeSpellCommand(state: GameState, payload: Readonly<Record<string, unknown>>) {
  const spellId = payload.spellId;
  if (typeof spellId !== 'string' || !state.knownSpellIds.has(spellId)) {
    throw new Error('Only learned spells can be improved.');
  }
  const spell = spells.find((item) => item.id === spellId);
  if (spell === undefined) {
    throw new Error('Spell offer not found.');
  }
  const rank = spellRankFor(state, spellId);
  if (rank >= MAX_SPELL_RANK) {
    throw new Error('This spell already reached its maximum rank.');
  }
  if (state.player.level < spell.requiredLevel) {
    throw new Error(`Improving this spell requires level ${spell.requiredLevel}.`);
  }
  if (state.dungeon.gold < SPELL_UPGRADE_COST) {
    throw new Error('Not enough Gold.');
  }
  state.services.ledger.apply(state.dungeon, -SPELL_UPGRADE_COST, `upgrade-spell:${spellId}`);
  state.player.spellRanks[spellId] = rank + 1;
}
