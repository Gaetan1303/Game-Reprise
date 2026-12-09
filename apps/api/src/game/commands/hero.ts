import type { GameState, HeroStatId } from '../state/types.js';
import {
  heroPreparedSpellLimit,
  skillAvailableForHero,
  heroClassFor,
  spellRankFor,
} from '../systems/hero.js';
import { PRIMARY_STAT_IDS, PRIMARY_STAT_CREATION_MAX } from '../../../../../packages/domain/src/stats.js';
import { skillById, equipmentById, portraitById, spells } from '../../../../../packages/content/src/index.js';
import type { HeroClassId } from '../../../../../packages/contracts/src/rooms.js';
import { MAX_EQUIPPED_SKILLS, MAX_SPELL_RANK, SPELL_UPGRADE_COST } from '../state/definitions.js';

export function togglePreparedSpellCommand(state: GameState, payload: Readonly<Record<string, unknown>>) {
  const spellId = payload.spellId;
  if (state.activeView !== 'amenity-room' || state.activeAmenityId !== 'player-quarters') {
    throw new Error('Open Loki’s Quarters to prepare spells.');
  }
  if (typeof spellId !== 'string' || !state.knownSpellIds.has(spellId)) {
    throw new Error('Only learned spells can be prepared.');
  }
  if (state.preparedSpellIds.has(spellId)) {
    if (state.preparedSpellIds.size <= 1) {
      throw new Error('Keep at least one spell prepared.');
    }
    state.preparedSpellIds.delete(spellId);
  } else {
    if (state.preparedSpellIds.size >= heroPreparedSpellLimit(state)) {
      throw new Error(`Prepare no more than ${heroPreparedSpellLimit(state)} spells.`);
    }
    state.preparedSpellIds.add(spellId);
  }
}

export function allocateStatCommand(state: Pick<GameState, 'player'>, payload: Readonly<Record<string, unknown>>) {
  const stat = payload.stat;
  if (typeof stat !== 'string' || !PRIMARY_STAT_IDS.includes(stat as HeroStatId)) {
    throw new TypeError('Choose a valid stat to improve.');
  }
  if (state.player.statPoints < 1) {
    throw new Error('No Stat Points are available. Level up to gain more.');
  }
  const statId = stat as HeroStatId;
  if (state.player.stats[statId] >= PRIMARY_STAT_CREATION_MAX && state.player.level === 1) {
    throw new Error(`Creation values cannot exceed ${PRIMARY_STAT_CREATION_MAX}.`);
  }
  state.player.stats[statId] += 1;
  state.player.statPoints -= 1;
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
    if (!skillAvailableForHero(state, skillId)) {
      throw new Error(
        skill.classId !== 'any' && skill.classId !== state.player.classId
          ? `Requires the ${heroClassFor(skill.classId as HeroClassId).title} class.`
          : `Requires level ${skill.requiredLevel}.`,
      );
    }
    if (state.player.skillPoints < 1) {
      throw new Error('No Skill Points are available. Level up to gain more.');
    }
    state.player.skills[skillId] = 1;
    state.player.skillPoints -= 1;
  } else {
    if (rank < 1) {
      throw new Error('Unlock this skill before improving it.');
    }
    if (rank >= skill.maxRank) {
      throw new Error('This skill already reached its maximum rank.');
    }
    if (state.player.skillPoints < 1) {
      throw new Error('No Skill Points are available. Level up to gain more.');
    }
    state.player.skills[skillId] = rank + 1;
    state.player.skillPoints -= 1;
  }
}

export function equipSkillCommand(state: Pick<GameState, 'player'>, payload: Readonly<Record<string, unknown>>, actionId: string) {
  const skillId = payload.skillId;
  const skill = typeof skillId === 'string' ? skillById(skillId) : undefined;
  if (typeof skillId !== 'string' || skill === undefined || (state.player.skills[skillId] ?? 0) < 1) {
    throw new Error('Only unlocked skills can be equipped.');
  }
  if (actionId === 'equip-skill') {
    if (skill.classId !== 'any' && skill.classId !== state.player.classId) {
      throw new Error(`Requires the ${heroClassFor(skill.classId).title} class.`);
    }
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

export function equipEquipmentCommand(state: Pick<GameState, 'player'>, payload: Readonly<Record<string, unknown>>, actionId: string) {
  const equipmentId = payload.equipmentId;
  const item = typeof equipmentId === 'string' ? equipmentById(equipmentId) : undefined;
  if (item === undefined) {
    throw new TypeError('Choose valid equipment.');
  }
  if (actionId === 'equip-equipment') {
    if (item.classId !== state.player.classId) {
      throw new Error(`Requires the ${heroClassFor(item.classId).title} class.`);
    }
    state.player.equippedEquipmentId = item.id;
  } else {
    if (state.player.equippedEquipmentId !== item.id) {
      throw new Error('This equipment is not currently equipped.');
    }
    state.player.equippedEquipmentId = null;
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
