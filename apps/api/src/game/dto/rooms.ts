import { monsterCreationCost } from '../npc/perks.js';
import { residentPortrait } from '../raid/images.js';
import type { GameState, DungeonFloorSlot, RoomSlot } from '../state/types.js';
import type { Occupant, Room } from '../../../../../packages/domain/src/models.js';
import { traps, monsters, type TrapDef, type MonsterDef } from '../../../../../packages/content/src/index.js';
import {
  MONSTER_EXPERIENCE_TO_LEVEL,
  SLAVE_TRAIN_COST,
  SLAVE_TRAIN_XP,
  SLAVE_CARE_COST,
  TRAP_COSTS,
  MONSTER_TRAINING_COST,
  MAX_MONSTER_LEVEL,
} from '../state/definitions.js';
import { resolveMedia } from '../../../../../packages/content/src/imageResolver.js';
import type { RoomAction, RoomDto } from '../../../../../packages/contracts/src/rooms.js';
import { pending } from '../workforce/orders.js';
import { makeAction } from './actions.js';
import { getRoom, getAvailableSlave, starterDefenses, getPostableSlave } from '../state/rooms.js';
import { slaveLustStage } from '../systems/characters.js';
import { slaveMaxHp } from '../systems/allies.js';
import { SIN_ACT_COHERENCE_COST } from '../sins/engine.js';
import { isSlaveOnMission } from '../missions/runtime.js';

export function roomOccupantDto(state: Pick<GameState, 'dungeon'>, occupant: Occupant | null, roomTier = 1) {
  if (occupant === null) {
    return null;
  }
  if (occupant.kind === 'slave') {
    const slave = state.dungeon.slaves.get(occupant.slaveId);
    return {
      kind: 'slave' as const,
      icon: 'slave',
      label: slave?.name ?? occupant.slaveId,
      ...(slave?.portrait === undefined || slave.portrait === null ? {} : { image: residentPortrait(slave.portrait, slaveLustStage(slave).stage) ?? slave.portrait }),
      ...(slave?.level === undefined ? {} : { level: slave.level }),
    };
  }
  if (occupant.kind === 'trap') {
    const definition = traps.find((item) => item.id === occupant.trapId);
    return {
      kind: 'trap' as const,
      icon: 'trap',
      label: definition?.title ?? occupant.trapId,
      ...(definition === undefined ? {} : { image: definition.image }),
      level: roomTier,
      effect: occupant.effect,
      magnitude: occupant.magnitude,
      armed: occupant.armed,
    };
  }
  const definition = monsters.find((item) => item.id === occupant.monsterId);
  const evolution = definition?.evolutions.find((item) => item.id === occupant.evolutionId);
  return {
    kind: 'monster' as const,
    icon: 'monster',
    label: evolution?.title ?? definition?.title ?? occupant.monsterId,
    ...(evolution?.image === undefined
      ? definition === undefined
        ? {}
        : { image: definition.image }
      : { image: evolution.image }),
    level: occupant.level,
    experience: occupant.experience,
    experienceToNextLevel: MONSTER_EXPERIENCE_TO_LEVEL,
    hp: occupant.hp,
    attack: occupant.attack,
    ...(definition === undefined ? {} : { combatStyle: definition.combatStyle }),
    ...(definition === undefined || definition.lustAttack <= 0 ? {} : { lustAttack: definition.lustAttack }),
    evolution: evolution?.title ?? 'Base Form',
    evolutions: definition === undefined || occupant.evolutionId !== null
      ? []
      : definition.evolutions
          .filter((item) => occupant.level >= item.requiredLevel)
          .map((item) => item.title),
  };
}

function mediaForRoom(room: Room) {
  return resolveMedia(room.mediaId ?? '/images/rooms/empty_room.webp');
}

function floorSlotActions(state: Pick<GameState, 'floorSlots' | 'rank' | 'dungeon'>, slot: DungeonFloorSlot, index: number): RoomAction[] {
  const previousBuilt = index === 0 || state.floorSlots[index - 1]!.built;
  const rankUnlocked = state.rank >= slot.requiredRank;
  const canAfford = state.dungeon.gold >= slot.cost;
  const reason = pending(state, slot.roomId) ? 'Chantier en attente.' : !rankUnlocked
    ? `Available at Rank ${slot.requiredRank}.`
    : !previousBuilt
      ? 'Build the previous floor first.'
      : !canAfford
        ? 'Not enough Gold.'
        : '';
  return [
    makeAction(
      'build-room',
      `${slot.cost} Gold`,
      rankUnlocked && previousBuilt && canAfford && !pending(state, slot.roomId),
      reason,
    ),
  ];
}

function slaveRoomActions(state: GameState, slot: RoomSlot, index: number): RoomAction[] {
  if (!slot.built) {
    const previousBuilt = index === 0 || state.slaveRooms[index - 1]!.built;
    const canAfford = state.dungeon.gold >= slot.cost;
    const reason = pending(state, slot.roomId) ? 'Chantier en attente.' : !previousBuilt
      ? 'Build the previous room first.'
      : !canAfford
        ? 'Not enough Gold.'
        : '';
    return [makeAction('build-room', `${slot.cost} Gold`, previousBuilt && canAfford && !pending(state, slot.roomId), reason)];
  }

  const room = getRoom(state, slot.roomId);
  const availableSlave = getAvailableSlave(state);
  const assignedSlave = room.occupants.find((occupant) => occupant.kind === 'slave');
  const assignedOnMission = assignedSlave?.kind === 'slave' && isSlaveOnMission(state, assignedSlave.slaveId);
  const assignedMissionReason = assignedOnMission ? 'Ce personnage est actuellement en mission.' : '';
  const actions = [
    makeAction('open-room', 'Open Room', true, ''),
    makeAction(
      'assign-slave',
      'Assign Slave',
      room.occupants.length === 0 && availableSlave !== undefined,
      room.occupants.length > 0 ? 'This room is occupied.' : 'No available slaves.',
      availableSlave === undefined ? undefined : { slaveId: availableSlave.id },
    ),
    makeAction(
      'unassign-slave',
      'Unassign',
      assignedSlave?.kind === 'slave' && !assignedOnMission,
      assignedSlave?.kind !== 'slave' ? 'This room has no assigned slave.' : assignedMissionReason,
    ),
    makeAction(
      'train-slave',
      `Train · +${SLAVE_TRAIN_XP} XP · ${SLAVE_TRAIN_COST} Gold`,
      assignedSlave?.kind === 'slave' && !assignedOnMission && state.dungeon.gold >= SLAVE_TRAIN_COST,
      assignedSlave?.kind !== 'slave' ? 'Assign a slave first.' : assignedMissionReason || 'Not enough Gold.',
    ),
    makeAction(
      'train-slave-lust',
      `Train Lust · ${SIN_ACT_COHERENCE_COST} COH`,
      (() => {
        const occupant = room.occupants.find((item) => item.kind === 'slave');
        if (occupant?.kind !== 'slave') {
          return false;
        }
        const slave = state.dungeon.slaves.get(occupant.slaveId);
        return (
          slave !== undefined &&
          !isSlaveOnMission(state, slave.id) &&
          slaveLustStage(slave).stage !== 'broken' &&
          state.activeRaid === null &&
          state.player.soul.coherence >= SIN_ACT_COHERENCE_COST
        );
      })(),
      (() => {
        const occupant = room.occupants.find((item) => item.kind === 'slave');
        const slave = occupant?.kind === 'slave' ? state.dungeon.slaves.get(occupant.slaveId) : undefined;
        if (slave === undefined) {
          return 'Assign a slave first.';
        }
        if (isSlaveOnMission(state, slave.id)) return 'Ce personnage est actuellement en mission.';
        if (slaveLustStage(slave).stage === 'broken') {
          return 'She is completely overwhelmed — let her lust cool down first.';
        }
        if (state.activeRaid !== null) {
          return 'Training is unavailable during a raid.';
        }
        return state.player.soul.coherence < SIN_ACT_COHERENCE_COST ? 'Pas assez de cohérence.' : '';
      })(),
      (() => {
        const occupant = room.occupants.find((item) => item.kind === 'slave');
        return occupant?.kind === 'slave' ? { slaveId: occupant.slaveId } : undefined;
      })(),
    ),
    makeAction(
      'recover-slave',
      `Recover (${SLAVE_CARE_COST} Gold)`,
      (() => {
        const occupant = room.occupants.find((item) => item.kind === 'slave');
        if (occupant?.kind !== 'slave') {
          return false;
        }
        const slave = state.dungeon.slaves.get(occupant.slaveId);
        if (slave === undefined || slave.raidEquipped !== true || isSlaveOnMission(state, slave.id)) {
          return false;
        }
        const maxHp = slave.raidMaxHp ?? slaveMaxHp(slave);
        return state.dungeon.gold >= SLAVE_CARE_COST && (slave.raidHp ?? maxHp) < maxHp;
      })(),
      !room.occupants.some((occupant) => occupant.kind === 'slave')
        ? 'Assign a slave first.'
        : assignedMissionReason || 'Only an equipped defense slave needs recovery.',
      (() => {
        const occupant = room.occupants.find((item) => item.kind === 'slave');
        return occupant?.kind === 'slave' ? { slaveId: occupant.slaveId } : undefined;
      })(),
    ),
    makeAction('move-room-up', 'Move Up', state.layoutEditing && index > 0, 'Enable Edit Layout first.'),
    makeAction(
      'move-room-down',
      'Move Down',
      state.layoutEditing && index < state.slaveRooms.length - 1,
      'Enable Edit Layout first.',
    ),
  ];
  return actions;
}

const COMBAT_STYLE_LABELS: Record<string, string> = {
  physical: 'Physical',
  lust: 'Lust',
  arcane: 'Arcane',
  control: 'Control',
};

function trapSummary(trap: TrapDef): string {
  const effect =
    trap.effect === 'damage'
      ? `Damage ${trap.magnitude}`
      : trap.effect === 'lust'
        ? `Lust ${trap.magnitude}`
        : trap.effect === 'slow'
          ? `Slow ${trap.magnitude}%`
          : `Stun ${trap.magnitude}`;
  const trigger = trap.trigger === 'room_entry' ? 'triggers on room entry' : 'triggers on enemy action';
  return `${effect} · ${trigger}`;
}

function monsterSummary(monster: MonsterDef): string {
  const style = COMBAT_STYLE_LABELS[monster.combatStyle] ?? monster.combatStyle;
  const attack = Math.max(1, monster.attack);
  const lust = monster.lustAttack > 0 ? ` · Lust ${monster.lustAttack}` : '';
  return `HP ${monster.hp} · Attack ${attack}${lust} · ${style}`;
}

function floorRoomActions(state: GameState, room: Room): RoomAction[] {
  const postedSlave = room.occupants.find((occupant) => occupant.kind === 'slave');
  const postedOnMission = postedSlave?.kind === 'slave' && isSlaveOnMission(state, postedSlave.slaveId);
  const postedMissionReason = postedOnMission ? 'Ce personnage est actuellement en mission.' : '';
  const starter = !state.setupComplete;
  if (state.storyFlags.PROLOGUE_V04 && starter) {
    if (state.onboardingStage !== 'learning') return [];
    const oldTrap = room.occupants.find(occupant => occupant.kind === 'trap' && !occupant.armed);
    if (room.id === 'floor-1' && (oldTrap || room.occupants.length === 0)) {
      return traps.map(trap => {
        const cost = TRAP_COSTS[trap.id]!;
        return makeAction(oldTrap?.kind === 'trap' && oldTrap.trapId === trap.id ? 'arm-trap' : 'place-trap',
          'R\u00e9parer ' + trap.title + ' - ' + cost + ' or', state.dungeon.gold >= cost, 'Or insuffisant.',
          { occupantId: trap.id, image: trap.image, description: trapSummary(trap) });
      });
    }
    if (room.occupants.length > 0) return [makeAction('remove-occupant', 'Annuler cette d\u00e9fense', true, '')];
    if (room.id === 'floor-2') {
      return monsters.map(monster => {
        const cost = monsterCreationCost(state, monster.id);
        return makeAction('place-monster', 'Invoquer ' + monster.title + ' - ' + cost + ' or', state.dungeon.gold >= cost, 'Or insuffisant.',
          { occupantId: monster.id, image: monster.image, description: monsterSummary(monster) });
      });
    }
    return [];
  }
  const occupied = room.occupants.length > 0;
  if (starter && occupied) {
    return [makeAction('remove-occupant', 'Choose Another Room', true, '')];
  }
  const selected = starter ? starterDefenses(state) : { trap: false, monster: false };
  const hasTrap = room.occupants.some((occupant) => occupant.kind === 'trap');
  const hasMonster = room.occupants.some((occupant) => occupant.kind === 'monster');
  const availableTraps = starter
    ? (!hasTrap && !selected.trap ? traps : [])
    : (room.occupants.filter(occupant => occupant.kind === 'trap').length < room.tier ? traps : []);
  const availableMonsters = starter
    ? (!hasMonster && !selected.monster ? monsters : [])
    : (!hasMonster ? monsters : []);
  const placementActions: RoomAction[] = availableTraps.map((trap) => {
    const cost = TRAP_COSTS[trap.id]!;
    const stock = state.domainInventory.stacks.find(item => item.definitionId === `trap:${trap.id}`)?.quantity ?? 0;
    return makeAction(
      'place-trap',
      starter ? `Libre · ${trap.title}` : stock > 0 ? `Installer · ${trap.title} (${stock} en réserve)` : `${trap.title} · ${cost} or`,
      starter || stock > 0 || state.dungeon.gold >= cost,
      starter || stock > 0 ? '' : 'Or insuffisant.',
      {
        occupantId: trap.id,
        version: state.dungeon.version,
        image: trap.image,
        description: trapSummary(trap),
      },
    );
  });
  for (const monster of availableMonsters) {
    const cost = monsterCreationCost(state, monster.id);
    const inReserve = state.dungeon.monsterReserve?.some((item) => item.monsterId === monster.id) ?? false;
    placementActions.push(
      makeAction(
        'place-monster',
        starter ? `Free · ${monster.title}` : inReserve ? `Réinstaller · ${monster.title} (réserve)` : `${monster.title} · ${cost} Gold`,
        starter || inReserve || state.dungeon.gold >= cost,
        starter || inReserve ? '' : 'Not enough Gold.',
        {
          occupantId: monster.id,
          image: monster.image,
          description: monsterSummary(monster),
        },
      ),
    );
  }
  if (starter) {
    return placementActions.length === 0
      ? [makeAction('remove-occupant', 'Choose Another Room', true, '')]
      : placementActions;
  }

  const actions: RoomAction[] = [
    makeAction(
      'remove-occupant',
      'Remove Occupant',
      occupied && !postedOnMission,
      postedMissionReason || 'This room is empty.',
      undefined,
      'Remove this occupant?',
    ),
    makeAction(
      'upgrade-room',
      room.tier >= 3
        ? 'Upgrade Room (3/3)'
        : `Upgrade Room (${room.tier}/3) · ${(room.tier + 1) ** 2 * 1_000} Gold`,
      room.tier < 3 && !pending(state, room.id) && state.dungeon.gold >= BigInt((room.tier + 1) ** 2 * 1_000),
      pending(state, room.id) ? 'Chantier en attente.' : room.tier >= 3 ? 'Maximum tier reached.' : 'Not enough Gold.',
    ),
  ];
  for (const definition of traps) {
    const cost = TRAP_COSTS[definition.id]!;
    actions.push(makeAction('buy-trap', `Acheter ${definition.title} · ${cost} or`, state.dungeon.gold >= cost,
      'Or insuffisant.', { occupantId: definition.id, version: state.dungeon.version, image: definition.image, description: trapSummary(definition) }));
  }
  for (const installed of room.occupants.filter(occupant => occupant.kind === 'trap')) {
    actions.push(makeAction('remove-trap', `Retirer ${traps.find(item => item.id === installed.trapId)?.title ?? installed.trapId}`,
      true, '', { occupantId: installed.id, version: state.dungeon.version }));
    for (const definition of traps.filter(item => item.id !== installed.trapId)) {
      const stock = state.domainInventory.stacks.find(item => item.definitionId === `trap:${definition.id}`)?.quantity ?? 0;
      const cost = TRAP_COSTS[definition.id]!;
      actions.push(makeAction('replace-trap', `Remplacer par ${definition.title}${stock > 0 ? ' · Réserve' : ` · ${cost} or`}`,
        stock > 0 || state.dungeon.gold >= cost, 'Or insuffisant.',
        { occupantId: definition.id, replaceId: installed.id, version: state.dungeon.version, image: definition.image,
          description: trapSummary(definition) }));
    }
  }
  for (const trap of room.occupants.filter((occupant) => occupant.kind === 'trap')) {
    actions.push(
      makeAction(
        trap.armed ? 'disarm-trap' : 'arm-trap',
        `${trap.armed ? 'Désarmer' : 'Armer'} ${traps.find(item => item.id === trap.trapId)?.title ?? trap.trapId}`,
        true,
        '',
        { occupantId: trap.id },
      ),
    );
  }
  if (postedSlave?.kind === 'slave') {
    actions.push(
      makeAction(
        'recall-slave',
        'Recall Slave',
        !postedOnMission,
        postedMissionReason,
        { slaveId: postedSlave.slaveId },
      ),
    );
  } else if (hasMonster) {
    const available = getPostableSlave(state);
    actions.push(
      makeAction(
        'post-slave',
        available === undefined ? 'Post Slave' : `Post Slave · ${available.name}`,
        available !== undefined,
        available === undefined ? 'No slave is available to post here.' : '',
        available === undefined ? undefined : { slaveId: available.id },
      ),
    );
  }
  const monster = room.occupants.find((occupant) => occupant.kind === 'monster');
  if (monster?.kind === 'monster') {
    const definition = monsters.find((item) => item.id === monster.monsterId);
    actions.push(
      makeAction(
        'train-monster',
        `Train Monster · ${MONSTER_TRAINING_COST} Gold`,
        monster.level < MAX_MONSTER_LEVEL && state.dungeon.gold >= MONSTER_TRAINING_COST,
        monster.level >= MAX_MONSTER_LEVEL ? 'Maximum level reached.' : 'Not enough Gold.',
      ),
    );
    if (definition !== undefined && monster.evolutionId === null) {
      for (const evolution of definition.evolutions) {
        actions.push(
          makeAction(
            'evolve-monster',
            `Evolve · ${evolution.title} (+${evolution.hpBonus} HP, +${evolution.attackBonus} Attack)`,
            monster.level >= evolution.requiredLevel,
            `Requires level ${evolution.requiredLevel}.`,
            { evolutionId: evolution.id, image: evolution.image },
          ),
        );
      }
    }
  }
  return [...placementActions, ...actions];
}

function toRoomDto(
  state: GameState,
  room: Room,
  category: 'slave_room' | 'dungeon_floor',
  actions: RoomAction[],
  built = true,
  cost?: bigint,
): RoomDto {
  const occupants = room.occupants.map((occupant) => roomOccupantDto(state, occupant, room.tier)!);
  const foreground = occupants.find((occupant) => occupant.image !== undefined);
  return {
    id: room.id,
    title: room.title,
    category,
    built,
    ...(cost === undefined ? {} : { cost: cost.toString() }),
    tier: room.tier,
    occupant: occupants[0] ?? null,
    occupants,
    // Occupied rooms showcase their resident instead of the generic room art.
    media: foreground?.image === undefined ? mediaForRoom(room) : resolveMedia(foreground.image),
    actions,
  };
}

export function listSlaveRoomDtos(state: GameState): RoomDto[] {
  return state.slaveRooms.map((slot, index) => {
    if (!slot.built) {
      return {
        id: slot.id,
        title: slot.title,
        category: 'slave_room',
        built: false,
        cost: slot.cost.toString(),
        occupant: null,
        occupants: [],
        media: resolveMedia('/images/rooms/unbuilt_other.webp'),
        actions: slaveRoomActions(state, slot, index),
      };
    }
    const room = getRoom(state, slot.roomId);
    return toRoomDto(
      state,
      room,
      'slave_room',
      slaveRoomActions(state, slot, index),
      true,
      slot.cost,
    );
  });
}

export function listDungeonRoomDtos(state: GameState): RoomDto[] {
  const builtRooms = state.floorRoomIds.map((id, index) => {
    const room = getRoom(state, id);
    return toRoomDto(
      state,
      room,
      'dungeon_floor',
      [
        ...floorRoomActions(state, room),
        makeAction('move-room-up', 'Move Up', state.layoutEditing && index > 0, 'Enable Edit Layout first.'),
        makeAction(
          'move-room-down',
          'Move Down',
          state.layoutEditing && index < state.floorRoomIds.length - 1,
          'Enable Edit Layout first.',
        ),
      ],
    );
  });
  const unbuiltRooms = state.floorSlots
    .map((slot, index) => ({ slot, index }))
    .filter(({ slot }) => !slot.built)
    .map(({ slot, index }) => ({
      id: slot.roomId,
      title: slot.title,
      category: 'dungeon_floor' as const,
      built: false,
      cost: slot.cost.toString(),
      occupant: null,
      occupants: [],
      media: resolveMedia('/images/rooms/unbuilt_room.webp'),
      actions: floorSlotActions(state, slot, index),
    }));
  return [...builtRooms, ...unbuiltRooms];
}
