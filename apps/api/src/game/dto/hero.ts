import { pactOffers } from '../soul/pacts.js';
import { powerContext, slotLimits, fitsTrap } from '../../../../../packages/content/src/soulContexts.js';
import { rankCosts, trainablePowers } from '../soul/progression.js';
import { soulPaths, soulSignatures, soulPowers } from '../../../../../packages/content/src/soul.js';
import { activeHybrids, hybrids, mutations, levelCap, availablePowers, pathOf, architectureLoad } from '../soul/architecture.js';
import { sinExperience } from '../urban/registry.js';
import { sinDto } from '../sins/engine.js';
import { heritageBonuses, recommendedAllocation } from '../onboarding/heritage.js';
import type { GameState } from '../state/types.js';
import type {
  HeroSkillDto,
  DungeonAction,
} from '../../../../../packages/contracts/src/rooms.js';
import {
  type SkillDef,
  TIER_LABELS,
  TREE_LABELS,
  branchLabelOf,
  rankCostOf,
  heroClassArtwork,
  portraitById,
  skills,
  equipmentById,
  portraits,
} from '../../../../../packages/content/src/index.js';
import { activeEquipmentLoadout } from '../../../../../packages/domain/src/equipment.js';
import {
  talentFeatureReason,
  talentLockReason,
  talentRequirementReasons,
  heroUpkeepDiscountPercent,
  heroCaptureExperienceBonusPercent,
  heroManaPerNight,
  heroEnergyPerNight,
  heroMaterialsCapacityPercent,
  heroPreparedSpellLimit,
  spellMagnitudeBonusPercent,
  shadowStrikeDamage,
} from '../systems/hero.js';
import { spiritualLoad } from '../soul/charge.js';
import { sanctuaryReason } from '../soul/access.js';
import { makeDungeonAction } from './actions.js';
import { heroProgressionDto } from './heroProgression.js';
import {
  ARCANE_SPELL_MAGNITUDE_BONUS_PERCENT,
  BASE_STAT_VALUE,
  SPELL_RANK_MAGNITUDE_BONUS_PERCENT,
  MAX_EQUIPPED_SKILLS,
  SHADOW_STRIKE_ENERGY_COST,
  MAX_PREPARED_SPELLS,
  SHADOW_STRIKE_BASE_DAMAGE,
  STAT_DEFINITIONS,
} from '../state/definitions.js';
import { MONSTER_LIMIT_BREAK_MAX, MONSTER_MAGIC_MANA_COST } from '../../../../../packages/content/src/monsters.js';
import { AFFINITY_IDS } from '../../../../../packages/domain/src/stats.js';
import { sanctuaryDialogue } from '../dialogue/heroTalk.js';

function heroSkillDto(state: Pick<GameState, 'player'>, skill: SkillDef): HeroSkillDto {
  const rank = state.player.skills[skill.id] ?? 0;
  const unlocked = rank >= 1;
  const equipped = state.player.equippedSkillIds.includes(skill.id);
  const points = state.player.skillPoints;
  const nextCost = rankCostOf(skill, Math.max(1, Math.min(rank + 1, skill.maxRank)));
  const locked = unlocked ? null : talentLockReason(state, skill);
  const featureReason = talentFeatureReason(skill);
  const lockReason = locked ?? (featureReason !== null ? featureReason : '');
  const canAfford = points >= nextCost;
  const actions: DungeonAction[] = [];
  if (!unlocked) {
    actions.push(
      makeDungeonAction(
        'unlock-skill',
        `Apprendre · ${nextCost} PG`,
        lockReason === '' && canAfford,
        lockReason !== ''
          ? lockReason
          : `Requires ${nextCost} Skill Point${nextCost > 1 ? 's' : ''}.`,
        { skillId: skill.id },
      ),
    );
  } else if (rank < skill.maxRank) {
    const upgradeReason = talentLockReason(state, skill);
    actions.push(
      makeDungeonAction(
        'upgrade-skill',
        `Améliorer au rang ${rank + 1} · ${nextCost} PG`,
        upgradeReason === null && canAfford,
        upgradeReason ??
          `Requires ${nextCost} Skill Point${nextCost > 1 ? 's' : ''}.`,
        { skillId: skill.id },
      ),
    );
  } else {
    actions.push(
      makeDungeonAction(
        'upgrade-skill',
        'Rank Maximum',
        false,
        'This skill already reached its maximum rank.',
        { skillId: skill.id },
      ),
    );
  }
  if (unlocked) {
    actions.push(
      equipped
        ? makeDungeonAction('unequip-skill', 'Unequip', true, '', { skillId: skill.id })
        : makeDungeonAction(
            'equip-skill',
            'Equip',
            state.player.equippedSkillIds.length < MAX_EQUIPPED_SKILLS,
            `Equip no more than ${MAX_EQUIPPED_SKILLS} skills.`,
            { skillId: skill.id },
          ),
    );
  }
  const currentEffects = Object.fromEntries(
    Object.entries(skill.effects)
    .filter(([, value]) => typeof value === 'number')
    .map(([key, value]) => [key, (value as number) * rank]),
  );
  const nextRank = Math.min(skill.maxRank, rank + 1);
  const nextEffects = rank >= skill.maxRank
    ? currentEffects
    : Object.fromEntries(
      Object.entries(skill.effects)
        .filter(([, value]) => typeof value === 'number')
        .map(([key, value]) => [key, (value as number) * nextRank]),
    );
  const status = talentFeatureReason(skill) !== null
    ? 'feature-unavailable'
    : rank >= skill.maxRank
    ? 'maximum'
    : !unlocked && lockReason !== ''
      ? 'locked'
      : !unlocked
        ? 'available'
        : equipped
          ? 'equipped'
          : 'learned';
  return {
    id: skill.id,
    title: skill.title,
    description: skill.description,
    image: skill.image,
    tree: TREE_LABELS[skill.tree],
    classId: 'any',
    branchLabel: branchLabelOf(skill),
    tierLabel: TIER_LABELS[skill.tier],
    kindLabel: skill.kind,
    nextCost,
    requiredLevel: skill.requiredLevel,
    rank,
    maxRank: skill.maxRank,
    unlocked,
    equipped,
    status,
    currentEffects,
    nextEffects,
    prerequisites: talentRequirementReasons(state, skill),
    actions,
  };
}

export function heroDto(state: GameState) {
  const soul = state.player.soul;
  const detailed = state.activeRaid === null;
  const architecture = spiritualLoad(state);
  const sanctuary = sanctuaryReason(state);
  const primary = soulPaths.find(path => soul.active.some(id => pathOf(id) === path.id));
  const hybrid = soul.title ? activeHybrids(soul).find(entry => entry.id === soul.title) : undefined;
  const portraitClass = hybrid?.id ?? primary?.id ?? state.player.originId;
  const selectedPortrait =
    state.player.portraitId !== null ? portraitById(state.player.portraitId) : undefined;
  const general = skills.map(skill => heroSkillDto(state, skill));
  const activeLoadout = activeEquipmentLoadout(state.player.equipmentState);
  const equippedInstanceIds = new Set(Object.values(activeLoadout?.slots ?? {}));
  return {
    name: state.player.name,
    originId: state.player.originId,
    appearance: state.player.appearance,
    classId: primary?.id ?? 'architect',
    classTitle: (hybrid?.title ?? primary?.title) ?? "Architecte d’Âme",
    passiveTitle: 'Cicatrice de Sang',
    passiveDescription: primary?.branches ?? 'Premier Éveil en attente.',
    soul: { pacts: pactOffers(state), resonanceResource: architecture.resonanceResource, origin: soul.origin, active: [...soul.active], assimilated: [...soul.assimilated], mastery: {...soul.mastery},
      specialization: {...soul.specialization}, prepared: [...soul.prepared], learned: [...soul.learned],
      fragments: [...soul.fragments], coherence: soul.coherence, presets: structuredClone(soul.presets),
      report: soul.report, dialogue: sanctuaryDialogue(state), trapPrepared: [...soul.trapPrepared], limits:slotLimits,
      contexts:Object.fromEntries(availablePowers(soul).map(p=>[p.id,powerContext(p.id)])),
      trapEligible:availablePowers(soul).filter(p=>fitsTrap(p.id)).map(p=>p.id), analysis: soul.analysis && {...soul.analysis}, analyzed: [...soul.analyzed], quality:{...soul.quality},
      sanctuaryLevel:soul.sanctuaryLevel, effectiveLoads:Object.fromEntries(soul.assimilated.map(id=>[id,architectureLoad([id],soul.instanceMastery)])), ritual: soul.ritual && {mode:soul.ritual.mode,due:soul.ritual.due},
      instanceMastery:{...soul.instanceMastery}, resonance:[...soul.milestones], chapter:soul.chapter, pactUntil:soul.pactUntil, fragmentation:!!soul.debt,
      mutationRecords:soul.mutations.map(id=>soul.knownMutations.includes(id)?soul.mutationHistory.find(entry=>entry.id===id && entry.removed===null) ?? null:null),
      irreversible: soul.mutations.map(id=>soul.knownMutations.includes(id) && mutations.some(m=>m.id===id && m.permanent)),
      mutations: soul.mutations.map(id=>soul.knownMutations.includes(id)?mutations.find(m=>m.id===id)?.title:'Altération inconnue'),
      hybridRegistry: detailed ? hybrids.filter(entry => soul.hybridsSeen.includes(entry.id) || activeHybrids(soul).some(active => active.id === entry.id))
        .map(entry => ({ id: entry.id, title: entry.title, active: activeHybrids(soul).some(active => active.id === entry.id), selected: hybrid?.id === entry.id })) : [],
      hybrids: activeHybrids(soul), hybridsSeen: [...soul.hybridsSeen], title:soul.title, operation: soul.operation && {kind:soul.operation.kind,signature: soul.operation.signature, due: soul.operation.due}, capacity: architecture.baseCapacity, load: architecture.used, architecture,
      rankCosts, trainable: detailed ? [...trainablePowers] : [], paths: detailed ? soulPaths.map(path => ({ ...path, icon: `/images/icons/paths/${path.id}.webp`, artwork: heroClassArtwork(path.id), bonus: heritageBonuses[path.id], recommendedAllocation: recommendedAllocation[path.id] })) : [], signatures: detailed ? soulSignatures : [], powers: detailed ? soulPowers.filter(p=>(p.rank==='I' || trainablePowers.has(p.id) || p.id.startsWith('hybrid.')) && (!p.id.startsWith('hybrid.') || activeHybrids(soul).some(h=>h.power===p.id))) : [], available: availablePowers(soul).map(p => p.id),
      sanctuary: sanctuary === undefined, sanctuaryReason: sanctuary, minute: state.city.minuteOfDay },
    sin: { ...sinDto(state), experience: sinExperience(state) },
    combatSummary: {
      shadowStrike: { damage: shadowStrikeDamage(state), energy: SHADOW_STRIKE_ENERGY_COST },
      monsterMagicMana: MONSTER_MAGIC_MANA_COST,
      limitBreakMax: MONSTER_LIMIT_BREAK_MAX,
    },
    classes: soulPaths.map(p => ({id: p.id, title: p.title, passiveTitle: p.branches, passiveDescription: p.origin})),
    level: state.player.level,
    experience: state.player.experience,
    experienceToNextLevel:
      state.player.level >= levelCap(state.player.level, soul.chapter)
        ? 0
        : state.player.level * 100 - state.player.experience,
    statPoints: state.player.statPoints,
    skillPoints: state.player.skillPoints,
    stats: STAT_DEFINITIONS.map((definition) => ({
      id: definition.id,
      label: definition.label,
      value: state.player.stats[definition.id],
      base: 8,
      invested: Math.max(0, state.player.stats[definition.id] - 8 - (state.player.heritageBonusOrigin ? heritageBonuses[state.player.heritageBonusOrigin]?.stats[definition.id] ?? 0 : 0)),
      permanent: state.player.heritageBonusOrigin ? heritageBonuses[state.player.heritageBonusOrigin]?.stats[definition.id] ?? 0 : 0,
      temporary: 0,
      effective: state.player.stats[definition.id],
      formula: '8 base + points investis + bonus permanents/temporaire',
      sources: ['Création/niveau'],
      description: definition.description,
      action: makeDungeonAction(
        'allocate-stat',
        `+1 ${definition.label}`,
        state.player.statPoints >= 1,
        'No Stat Points available.',
        { stat: definition.id },
      ),
    })),
    derivedStats: [
      { id: 'shadow-strike-damage', label: 'Dégâts Frappe Ombre', value: shadowStrikeDamage(state), base: SHADOW_STRIKE_BASE_DAMAGE, formula: '16 base + force × 2', sources: ['Force', 'talents équipés', 'équipement'] },
      { id: 'spell-magnitude', label: 'Puissance des sorts', value: spellMagnitudeBonusPercent(state, ''), base: 0, formula: `+${SPELL_RANK_MAGNITUDE_BONUS_PERCENT} % par rang après le premier, +${ARCANE_SPELL_MAGNITUDE_BONUS_PERCENT} % par point de Magie au-delà de ${BASE_STAT_VALUE}, plus talents et équipement actif`, sources: ['Rangs de sort', 'Magie', 'talents', 'équipement'] },
      { id: 'capture-xp', label: 'Bonus XP de capture', value: heroCaptureExperienceBonusPercent(state), base: 0, formula: '2 % par point d’espionnage au-delà de 8', sources: ['Espionnage', 'talents', 'équipement'] },
      { id: 'upkeep-discount', label: 'Réduction entretien', value: heroUpkeepDiscountPercent(state), base: 0, formula: 'Somme des talents équipés, plafonnée à 80 %', sources: ['talents équipés'] },
      { id: 'prepared-spells', label: 'Emplacements de sorts', value: heroPreparedSpellLimit(state), base: MAX_PREPARED_SPELLS, formula: '4 + bonus talents équipés', sources: ['talents équipés'] },
      { id: 'mana-per-night', label: 'Mana après chaque nuit', value: heroManaPerNight(state), base: 0, formula: 'Bonus des talents équipés', sources: ['talents équipés'] },
      { id: 'energy-per-night', label: 'Énergie après chaque nuit', value: heroEnergyPerNight(state), base: 1, formula: '1 + bonus talents équipés', sources: ['talents équipés'] },
      { id: 'materials-capacity', label: 'Bonus capacité matériaux', value: heroMaterialsCapacityPercent(state), base: 0, formula: 'Somme des talents équipés', sources: ['talents équipés'] },
    ],
    affinities: AFFINITY_IDS.map((id) => ({ id, value: state.player.affinities[id] })),
    skills: general,
    ...(detailed && (state.activeView === 'hero' || state.activeView === 'sanctuary') ? { progression: heroProgressionDto(state, general) } : {}),
    equipment: state.player.equipmentState.inventory.instances.flatMap((instance) => {
      const item = equipmentById(instance.definitionId);
      if (item === undefined) return [];
      const equipped = equippedInstanceIds.has(instance.id);
      return {
        id: item.id,
        instanceId: instance.id,
        definitionId: item.id,
        title: item.title,
        description: item.description,
        image: item.image,
        rarity: item.rarity,
        rarityTier: item.rarityTier,
        slot: item.slot,
        itemLevel: item.itemLevel,
        requiredLevel: item.requiredLevel,
        value: item.value,
        effects: { ...item.effects },
        classId: 'any' as const,
        equipped,
        action: makeDungeonAction(
          equipped ? 'unequip-equipment' : 'equip-equipment',
          equipped ? 'Unequip' : 'Equip',
          true,
          '',
          { instanceId: instance.id, equipmentId: item.id },
        ),
      };
    }),
    equipmentLoadouts: state.player.equipmentState.loadouts.map((loadout) => ({
      id: loadout.id,
      name: loadout.name,
      active: loadout.id === state.player.equipmentState.activeLoadoutId,
      slots: { ...loadout.slots },
      activateAction: makeDungeonAction(
        'activate-equipment-loadout',
        loadout.id === state.player.equipmentState.activeLoadoutId
          ? 'Configuration active'
          : 'Activer',
        loadout.id !== state.player.equipmentState.activeLoadoutId,
        'Cette configuration est déjà active.',
        { loadoutId: loadout.id },
      ),
      renameAction: makeDungeonAction(
        'rename-equipment-loadout',
        'Renommer',
        true,
        '',
        { loadoutId: loadout.id },
      ),
      deleteAction: makeDungeonAction(
        'delete-equipment-loadout',
        'Supprimer',
        state.player.equipmentState.loadouts.length > 1 &&
          loadout.id !== state.player.equipmentState.activeLoadoutId,
        loadout.id === state.player.equipmentState.activeLoadoutId
          ? 'Activez une autre configuration avant de supprimer celle-ci.'
          : 'Gardez au moins une configuration.',
        { loadoutId: loadout.id },
      ),
    })),
    activeEquipmentLoadoutId: state.player.equipmentState.activeLoadoutId,
    createEquipmentLoadoutAction: makeDungeonAction(
      'create-equipment-loadout',
      'Nouvelle configuration',
      true,
      '',
      { name: `Configuration ${state.player.equipmentState.loadouts.length + 1}` },
    ),
    portrait: {
      id: state.player.portraitId,
      url: state.player.customPortraitUrl ?? selectedPortrait?.url ?? (portraitClass ? heroClassArtwork(portraitClass) : null),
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
