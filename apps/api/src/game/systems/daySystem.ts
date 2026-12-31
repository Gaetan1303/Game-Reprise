import { syncWorkforce } from '../workforce/clock.js';
import { settlePacts } from '../soul/pacts.js';
import { resolveNpcPerksDay } from '../npc/perks.js';
import type { GameState } from '../state/types.js';
import { BUILDING_DEFINITIONS, dayEvents, monsters, type DayEventDef } from '../../../../../packages/content/src/index.js';
import { SeededRandom } from '../../../../../packages/sim/src/index.js';
import { addMaterials, buildingLevel, BATHHOUSE_FATIGUE_RECOVERY_PER_LEVEL, GATHER_MATERIALS_AMOUNT, STOREROOM_UPKEEP_DISCOUNT_PER_LEVEL } from './materials.js';
import { currentBuildingUpkeep } from './buildingSystem.js';
import { addSlaveExperience, slaveLust, slaveLustStage, slaveIncomePercent, slaveEffectiveCharm, slaveFatigueRecoveryPercent } from './characters.js';
import { heroUpkeepDiscountPercent } from './hero.js';
import { startNightRaid } from '../raid/start.js';
import { resolveCityDay } from '../city/lifecycle.js';
import { ensureCityState } from '../city/state.js';
import { dungeonDto } from '../dto/dungeon.js';
import { contractDay } from '../urban/registry.js';
import { resolveSinDayEnd } from '../sins/engine.js';
import { buildNpcChain, commitNpcChain } from '../npc/chain.js';
import { resolveNpcPsycheDay } from './npcPsyche.js';
import { ensureRelations } from '../relations/engine.js';
import { relaxAllSuspicion } from '../relations/suspicion.js';

export function recoverDefenders(state: GameState, options: { restoreMonsters?: boolean } = {}) {
  const bathhouseRecovery = buildingLevel(state, 'bathhouse') * BATHHOUSE_FATIGUE_RECOVERY_PER_LEVEL;
  for (const slave of state.dungeon.slaves.values()) {
    const extraRecovery = Math.round(
      (10 * (slaveFatigueRecoveryPercent(slave) + bathhouseRecovery)) / 100,
    );
    if (extraRecovery > 0) {
      slave.fatigue = Math.max(0, slave.fatigue - extraRecovery);
    }
  }
  if (options.restoreMonsters === false) return;
  for (const room of state.dungeon.rooms.values()) {
    for (const occupant of room.occupants) {
      if (occupant.kind !== 'monster') {
        continue;
      }
      if (occupant.maxHp !== undefined && occupant.hp < occupant.maxHp) {
        occupant.hp = occupant.maxHp;
      }
      if (occupant.effects.length > 0) {
        occupant.effects = [];
      }
    }
  }
}

function runAssignedTasks(state: GameState) {
  // Boucles quotidiennes des slaves : tâches, lust des salles de monstres, repos.
  for (const slave of state.dungeon.slaves.values()) {
    const room = slave.roomId === null ? undefined : state.dungeon.rooms.get(slave.roomId);
    const assigned =
      room !== undefined &&
      room.occupants.some((occupant) => occupant.kind === 'slave' && occupant.slaveId === slave.id);
    if (!assigned) {
      continue;
    }
    if (room.kind !== 'slave_room') {
      // Postée dans une salle de monstres : les créatures s'occupent d'elle toute la nuit.
      const monster = room.occupants.find((occupant) => occupant.kind === 'monster');
      if (monster?.kind === 'monster') {
        const definition = monsters.find((item) => item.id === monster.monsterId);
        if (definition !== undefined && definition.lustAttack > 0) {
          slave.lust = Math.min(100, slaveLust(slave) + Math.max(5, Math.round(definition.lustAttack / 2)));
          addSlaveExperience(slave, 10 + Math.round(5 * slaveLustStage(slave).multiplier));
          slave.corruption += 1;
        } else {
          // Une créature physique — nuit éprouvante.
          slave.fatigue = Math.min(100, slave.fatigue + 15);
          if (slave.raidEquipped === true && (slave.raidHp ?? 0) > 0) {
            slave.raidHp = Math.max(0, (slave.raidHp ?? 0) - 5);
          }
        }
      }
    } else {
      const task = slave.task ?? null;
      if (task === 'entertain-guests' && slave.job === 'courtesan') {
        const earned = BigInt(80 + 10 * slaveEffectiveCharm(slave));
        state.services.ledger.apply(state.dungeon, earned, `task:${slave.id}:entertain-guests`);
        addSlaveExperience(slave, 15);
        slave.lust = Math.min(100, slaveLust(slave) + 15);
        slave.fatigue = Math.min(100, slave.fatigue + 10);
      } else if (task === 'tend-creatures' && slave.job === 'caretaker') {
        for (const other of state.dungeon.rooms.values()) {
          for (const occupant of other.occupants) {
            if (occupant.kind !== 'monster') {
              continue;
            }
            if (occupant.maxHp !== undefined && occupant.hp < occupant.maxHp) {
              occupant.hp = Math.min(occupant.maxHp, occupant.hp + 10);
            }
          }
        }
        addSlaveExperience(slave, 12);
        slave.fatigue = Math.min(100, slave.fatigue + 5);
      } else if (task === 'repair-traps' && slave.job === 'maintenance' && !state.dungeon.workforce) {
        for (const other of state.dungeon.rooms.values()) {
          for (const occupant of other.occupants) {
            if (occupant.kind === 'trap' && !occupant.armed) {
              occupant.armed = true;
            }
          }
        }
        addSlaveExperience(slave, 12);
        slave.fatigue = Math.min(100, slave.fatigue + 5);
      } else if (task === 'gather-materials' && slave.job === 'maintenance') {
        addMaterials(state, GATHER_MATERIALS_AMOUNT);
        addSlaveExperience(slave, 10);
        slave.fatigue = Math.min(100, slave.fatigue + 8);
      } else if (task === 'rest' && slave.job === 'idle') {
        slave.fatigue = Math.max(0, slave.fatigue - 10);
      }
      // Le lust retombe pendant la nuit, sauf si une créature s'est occupée d'elle.
      slave.lust = Math.max(0, slaveLust(slave) - 5);
    }
  }
}

function payIncomeBonuses(state: Pick<GameState, 'dungeon' | 'services'>, baseIncome: bigint, event: DayEventDef) {
  const slaveIncomeBonusPercent = [...state.dungeon.slaves.values()].reduce(
    (total, slave) => {
      const room = slave.roomId === null ? undefined : state.dungeon.rooms.get(slave.roomId);
      const assigned =
        room?.kind === 'slave_room' &&
        room.occupants.some((occupant) => occupant.kind === 'slave' && occupant.slaveId === slave.id);
      return assigned ? total + Math.max(0, slaveIncomePercent(slave)) : total;
    },
    0,
  );
  const slaveBonusIncome = (baseIncome * BigInt(slaveIncomeBonusPercent)) / 100n;
  if (slaveBonusIncome > 0n) {
    state.services.ledger.apply(state.dungeon, slaveBonusIncome, 'slave-training-income');
  }
  const eventIncome =
    (baseIncome * BigInt(event.incomeBonusPercent)) / 100n;
  if (eventIncome > 0n) {
    state.services.ledger.apply(state.dungeon, eventIncome, `daily-event:${event.id}`);
  }
  return eventIncome;
}

export function resolveBuildings(state: GameState) {
  // Boucles de gestion des bâtiments : production de matériaux puis entretien.
  const quarryLevel = buildingLevel(state, 'quarry');
  const workshopLevel = buildingLevel(state, 'workshop');
  const produced = state.dungeon.workforce ? 0 : quarryLevel * 4 + workshopLevel * 2;
  if (produced > 0) {
    addMaterials(state, produced);
  }
  const buildingUpkeep = currentBuildingUpkeep(BUILDING_DEFINITIONS, id => buildingLevel(state, id));
  // Comme l'upkeep quotidien, l'entretien des bâtiments ne peut pas rendre l'or négatif :
  // on paie ce qui est possible, le reste est impayé.
  const buildingUpkeepPaid = buildingUpkeep > 0
    ? state.dungeon.gold < BigInt(buildingUpkeep)
      ? Number(state.dungeon.gold)
      : buildingUpkeep
    : 0;
  if (buildingUpkeepPaid > 0) {
    state.services.ledger.apply(state.dungeon, -BigInt(buildingUpkeepPaid), 'building-upkeep');
  }
}

export function settleEconomy(state: GameState) {
  return state.services.economy.resolve(
    state.dungeon,
    heroUpkeepDiscountPercent(state) + buildingLevel(state, 'storeroom') * STOREROOM_UPKEEP_DISCOUNT_PER_LEVEL,
  );
}

export function resolveDaily(state: GameState) {
  // Idempotence : la journée ne peut être résolue qu'une seule fois. Un double
  // clic, une relance réseau ou un appel direct ne doit produire ni double
  // revenu, ni double propagation, ni double récompense.
  const city = ensureCityState(state);
  if (city.lastResolvedDay === state.day) {
    throw new Error('La journée a déjà été résolue ; terminez d’abord le raid de la nuit.');
  }
  syncWorkforce(state);
  const eventRng = new SeededRandom(state.day * 104_729 + state.dungeon.version);
  state.dayEvent = dayEvents[Math.floor(eventRng.next() * dayEvents.length)]!;
  const economy = settleEconomy(state);
  contractDay(state);
  recoverDefenders(state);
  runAssignedTasks(state);
  const eventIncome = payIncomeBonuses(state, economy.income, state.dayEvent);
  resolveBuildings(state);
  resolveCityDay(state);
  // Détente quotidienne de la suspicion personnelle (−4 par jour, voir docs/SUSPICION.md).
  relaxAllSuspicion(ensureRelations(state), 1);
  settlePacts(state);
  resolveSinDayEnd(state);
  state.player.soul.coherence = Math.min(100, state.player.soul.coherence + 30);
  // Vol de PNJ : décroissance d'attachement, repos de discrétion, reset des plafonds.
  const npcChain = buildNpcChain(state);
  npcChain.rollDay(state.day);
  // Psyché brisée / clergé corrompu : graines de corruption, messe noire, propagation.
  resolveNpcPsycheDay(state, npcChain);
  // Avantages des PNJ conquis : aubergiste brisée, réceptionniste brisée.
  resolveNpcPerksDay(state, npcChain);
  commitNpcChain(state, npcChain);
  state.player.mana = Math.min(10, state.player.mana + state.dayEvent.manaBonus);
  state.advanceClock();
  const active = startNightRaid(state);
  state.dungeon.version += 1;
  return {
    day: active.day,
    economy: {
      income: (economy.income + eventIncome).toString(),
      upkeep: economy.upkeep.toString(),
      upkeepPaid: economy.upkeepPaid.toString(),
      upkeepShortfall: economy.upkeepShortfall.toString(),
      balance: state.dungeon.gold.toString(),
    },
    raidId: active.id,
    report: null,
    dungeon: dungeonDto(state),
  };
}
