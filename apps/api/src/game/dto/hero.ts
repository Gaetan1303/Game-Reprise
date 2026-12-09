import type { GameState } from '../state/types.js';
import type {
  HeroSkillDto,
  HeroClassId,
  DungeonAction,
} from '../../../../../packages/contracts/src/rooms.js';
import {
  skillById,
  portraitById,
  skills,
  equipment,
  portraits,
} from '../../../../../packages/content/src/index.js';
import { heroClassFor } from '../systems/hero.js';
import { makeDungeonAction } from './actions.js';
import {
  MAX_EQUIPPED_SKILLS,
  HERO_CLASSES,
  MAX_PLAYER_LEVEL,
  STAT_DEFINITIONS,
} from '../state/definitions.js';
import { AFFINITY_IDS } from '../../../../../packages/domain/src/stats.js';

function heroSkillDto(state: Pick<GameState, 'player'>, skillId: string): HeroSkillDto {
  const skill = skillById(skillId);
  if (skill === undefined) {
    throw new Error(`Unknown skill "${skillId}".`);
  }
  const rank = state.player.skills[skill.id] ?? 0;
  const unlocked = rank >= 1;
  const equipped = state.player.equippedSkillIds.includes(skill.id);
  const levelOk = state.player.level >= skill.requiredLevel;
  const classOk = skill.classId === 'any' || skill.classId === state.player.classId;
  const points = state.player.skillPoints;
  const lockReason = !levelOk
    ? `Requires level ${skill.requiredLevel}.`
    : !classOk
      ? `Requires the ${heroClassFor(skill.classId as HeroClassId).title} class.`
      : '';
  const actions: DungeonAction[] = [];
  if (!unlocked) {
    actions.push(
      makeDungeonAction(
        'unlock-skill',
        'Unlock · 1 Skill Point',
        levelOk && classOk && points >= 1,
        lockReason !== '' ? lockReason : 'No Skill Points available.',
        { skillId: skill.id },
      ),
    );
  } else {
    actions.push(
      makeDungeonAction(
        'upgrade-skill',
        rank >= skill.maxRank ? 'Rank Maximum' : `Improve to Rank ${rank + 1} · 1 Skill Point`,
        rank < skill.maxRank && points >= 1,
        rank >= skill.maxRank
          ? 'This skill already reached its maximum rank.'
          : 'No Skill Points available.',
        { skillId: skill.id },
      ),
    );
    actions.push(
      equipped
        ? makeDungeonAction('unequip-skill', 'Unequip', true, '', { skillId: skill.id })
        : makeDungeonAction(
            'equip-skill',
            'Equip',
            classOk && state.player.equippedSkillIds.length < MAX_EQUIPPED_SKILLS,
            !classOk
              ? `Requires the ${skill.classId === 'any' ? 'any class' : heroClassFor(skill.classId).title} class.`
              : `Equip no more than ${MAX_EQUIPPED_SKILLS} skills.`,
            { skillId: skill.id },
          ),
    );
  }
  return {
    id: skill.id,
    title: skill.title,
    description: skill.description,
    image: skill.image,
    classId: skill.classId,
    requiredLevel: skill.requiredLevel,
    rank,
    maxRank: skill.maxRank,
    unlocked,
    equipped,
    actions,
  };
}

export function heroDto(state: GameState) {
  const selectedClass = HERO_CLASSES.find((heroClass) => heroClass.id === state.player.classId);
  if (selectedClass === undefined) {
    throw new Error(`Unknown hero class "${state.player.classId}".`);
  }
  const selectedPortrait =
    state.player.portraitId !== null ? portraitById(state.player.portraitId) : undefined;
  return {
    name: state.player.name,
    classId: selectedClass.id,
    classTitle: selectedClass.title,
    passiveTitle: selectedClass.passiveTitle,
    passiveDescription: selectedClass.passiveDescription,
    classes: HERO_CLASSES.map(({ id, title, passiveTitle, passiveDescription }) => ({
      id,
      title,
      passiveTitle,
      passiveDescription,
    })),
    level: state.player.level,
    experience: state.player.experience,
    experienceToNextLevel:
      state.player.level >= MAX_PLAYER_LEVEL
        ? 0
        : state.player.level * 100 - state.player.experience,
    statPoints: state.player.statPoints,
    skillPoints: state.player.skillPoints,
    stats: STAT_DEFINITIONS.map((definition) => ({
      id: definition.id,
      label: definition.label,
      value: state.player.stats[definition.id],
      description: definition.description,
      action: makeDungeonAction(
        'allocate-stat',
        `+1 ${definition.label}`,
        state.player.statPoints >= 1,
        'No Stat Points available.',
        { stat: definition.id },
      ),
    })),
    affinities: AFFINITY_IDS.map((id) => ({ id, value: state.player.affinities[id] })),
    skills: skills.map((skill) => heroSkillDto(state, skill.id)),
    equipment: equipment.map((item) => {
      const compatible = item.classId === state.player.classId;
      const equipped = item.id === state.player.equippedEquipmentId;
      return {
        id: item.id,
        title: item.title,
        description: item.description,
        image: item.image,
        classId: item.classId,
        equipped,
        action: makeDungeonAction(
          equipped ? 'unequip-equipment' : 'equip-equipment',
          equipped ? 'Unequip' : 'Equip',
          equipped || compatible,
          `Requires the ${heroClassFor(item.classId).title} class.`,
          { equipmentId: item.id },
        ),
      };
    }),
    portrait: {
      id: state.player.portraitId,
      url: state.player.customPortraitUrl ?? selectedPortrait?.url ?? null,
    },
    portraits: portraits.map((portrait) => ({
      id: portrait.id,
      title: portrait.title,
      url: portrait.url,
      selected: portrait.id === state.player.portraitId,
      action: makeDungeonAction(
        'set-portrait',
        portrait.id === state.player.portraitId ? 'Selected' : 'Set Portrait',
        portrait.id !== state.player.portraitId,
        '',
        { portraitId: portrait.id },
      ),
    })),
  };
}
