import type { GameState } from '../state/types.js';
import type { Dungeon, Occupant, Slave } from '../../../../../packages/domain/src/models.js';
import { slaveMaxHp } from '../systems/allies.js';
import { dungeonMaterials, RAW_MATERIAL_IDS } from '../systems/materials.js';
import { campaignUnits, localState } from './types.js';
import type {
  Campaign,
  CampaignLossReport,
  MilitaryStatus,
  MonsterLossReport,
  ResourceLossReport,
  TrapCombatSnapshot,
  TrapLossReport,
  UnitLossReport,
} from './types.js';

function domainState(state: GameState, id: string): GameState {
  if (id === state.dungeon.id) return state;
  const domain = state.versus?.domains.get(id);
  if (!domain) throw new Error('Domaine de campagne introuvable.');
  return localState(state, domain);
}

function characterStatus(status: string | undefined): MilitaryStatus | undefined {
  if (status === 'dead') return 'mort';
  if (status === 'disappeared') return 'disparu';
  if (status === 'detained') return 'detenu';
  return undefined;
}

export function militaryStatus(state: GameState, slave: Slave, campaign?: Campaign): MilitaryStatus {
  const persistent = characterStatus(state.dungeon.characters.get(slave.characterId ?? '')?.status);
  if (persistent) return persistent;
  if (campaign?.result === 'withdrawal' && campaignUnits(campaign).includes(slave.id)) return 'retraite';
  if (slave.mobilized) {
    if (campaign && !campaign.result) {
      if (campaign.encounter) return 'engage';
      if (state.versus && state.versus.resolved < campaign.due) return 'deplacement';
    }
    return 'mobilise';
  }
  const maxHp = slave.raidMaxHp ?? slaveMaxHp(slave);
  const hp = slave.raidHp ?? maxHp;
  if (hp <= 0) return 'indisponible';
  if (hp < maxHp) return 'blesse';
  if (slave.fatigue >= 80) return 'recuperation';
  return 'disponible';
}

function unitReport(state: GameState, domainId: string, slave: Slave, campaign?: Campaign): UnitLossReport {
  const maxHp = slave.raidMaxHp ?? slaveMaxHp(slave);
  const hp = slave.raidHp ?? maxHp;
  return {
    unitId: slave.id,
    ...(slave.characterId === undefined ? {} : { characterId: slave.characterId }),
    domainId,
    hpBefore: hp,
    hpAfter: hp,
    maxHpBefore: maxHp,
    maxHpAfter: maxHp,
    fatigueBefore: slave.fatigue,
    fatigueAfter: slave.fatigue,
    experienceBefore: slave.experience ?? 0,
    experienceAfter: slave.experience ?? 0,
    ...(slave.level === undefined ? {} : { levelBefore: slave.level, levelAfter: slave.level }),
    equipmentBefore: [...(slave.equipment ?? [])],
    equipmentAfter: [...(slave.equipment ?? [])],
    status: militaryStatus(state, slave, campaign),
    recoveryRequired: hp < maxHp || hp <= 0,
  };
}

function updateUnitReport(report: UnitLossReport, current: UnitLossReport): void {
  report.hpAfter = current.hpBefore;
  report.maxHpAfter = current.maxHpBefore;
  report.fatigueAfter = current.fatigueBefore;
  report.experienceAfter = current.experienceBefore;
  if (current.levelBefore !== undefined) {
    report.levelAfter = current.levelBefore;
  } else {
    delete report.levelAfter;
  }
  report.equipmentAfter = [...current.equipmentBefore];
  report.status = current.status;
  report.recoveryRequired = current.recoveryRequired;
}

function resourceReport(state: GameState, domainId: string, supply: number): ResourceLossReport {
  const materials = dungeonMaterials(state);
  const gold = state.dungeon.gold;
  return {
    domainId,
    materialsBefore: materials,
    materialsAfter: materials,
    materialsLost: 0,
    goldBefore: gold.toString(),
    goldAfter: gold.toString(),
    goldLost: '0',
    supply,
  };
}

function updateResourceReport(report: ResourceLossReport, current: ResourceLossReport): void {
  report.materialsAfter = current.materialsBefore;
  report.materialsLost = report.supply;
  report.goldAfter = current.goldBefore;
  report.goldLost = '0';
}

function monsterReports(state: GameState, domainId: string): MonsterLossReport[] {
  return [...state.dungeon.rooms.values()].flatMap(room => room.occupants.flatMap((occupant): MonsterLossReport[] => {
    if (occupant.kind !== 'monster') return [];
    const maxHp = occupant.maxHp ?? 0;
    return [{
      monsterId: occupant.id,
      roomId: room.id,
      domainId,
      hpBefore: occupant.hp,
      hpAfter: occupant.hp,
      maxHp,
      recoveryRequired: occupant.hp < maxHp || occupant.hp <= 0,
    }];
  }));
}

function trapReports(state: GameState, domainId: string): TrapLossReport[] {
  return [...state.dungeon.rooms.values()].flatMap(room => room.occupants.flatMap((occupant): TrapLossReport[] => {
    if (occupant.kind !== 'trap') return [];
    return [{
      trapId: occupant.id,
      roomId: room.id,
      domainId,
      armedBefore: occupant.armed,
      armedAfter: occupant.armed,
      cooldownBefore: occupant.cooldownUntilTick,
      cooldownAfter: occupant.cooldownUntilTick,
      triggered: occupant.lastTriggeredRaiderId !== null,
      repairRequired: !occupant.armed || occupant.cooldownUntilTick > 0 || occupant.lastTriggeredRaiderId !== null,
    }];
  }));
}

function inventoryQuantities(state: GameState): Map<string, number> {
  return new Map(state.domainInventory.stacks.map(stack => [stack.definitionId, stack.quantity]));
}

export function captureCampaignLosses(state: GameState, campaign: Campaign): CampaignLossReport {
  const source = domainState(state, campaign.from);
  const target = domainState(state, campaign.to);
  const units = campaignUnits(campaign).map(id => {
    const unit = source.dungeon.slaves.get(id);
    if (!unit) throw new Error('Unité de campagne introuvable.');
    return unitReport(source, campaign.from, unit, campaign);
  });
  const defenders = [...target.dungeon.slaves.values()].map(slave => unitReport(target, campaign.to, slave, campaign));
  const sourceInventory = inventoryQuantities(source);
  const targetInventory = inventoryQuantities(target);
  const itemIds = new Set([...sourceInventory.keys(), ...targetInventory.keys()]);
  const consumables = [...itemIds].filter(itemId => !RAW_MATERIAL_IDS.includes(itemId)).sort().map(itemId => {
    const before = (sourceInventory.get(itemId) ?? 0) + (targetInventory.get(itemId) ?? 0);
    return { itemId, before, after: before, consumed: 0 };
  });
  const report: CampaignLossReport = {
    campaignId: campaign.id,
    resolvedAt: campaign.due,
    units,
    defenders,
    monsters: monsterReports(target, campaign.to),
    equipment: [...units, ...defenders].map(entry => ({
      unitId: entry.unitId, before: [...entry.equipmentBefore], after: [...entry.equipmentAfter], lost: [],
    })),
    consumables,
    traps: trapReports(target, campaign.to),
    structures: [...target.dungeon.rooms.values()].map(room => ({
      roomId: room.id, domainId: campaign.to, tierBefore: room.tier, tierAfter: room.tier, damaged: false,
    })),
    resources: [resourceReport(source, campaign.from, campaign.supply), resourceReport(target, campaign.to, 0)],
    recoveryRequired: false,
  };
  report.recoveryRequired = [...units, ...defenders].some(entry => entry.recoveryRequired) ||
    report.monsters.some(entry => entry.recoveryRequired) || report.traps.some(entry => entry.repairRequired);
  return report;
}

function findMonster(dungeon: Dungeon, monsterId: string): { roomId: string; occupant: Extract<Occupant, { kind: 'monster' }> } | undefined {
  for (const room of dungeon.rooms.values()) {
    const occupant = room.occupants.find((entry): entry is Extract<Occupant, { kind: 'monster' }> =>
      entry.kind === 'monster' && entry.id === monsterId);
    if (occupant) return { roomId: room.id, occupant };
  }
  return undefined;
}

function findTrap(dungeon: Dungeon, trapId: string): { roomId: string; occupant: Extract<Occupant, { kind: 'trap' }> } | undefined {
  for (const room of dungeon.rooms.values()) {
    const occupant = room.occupants.find((entry): entry is Extract<Occupant, { kind: 'trap' }> =>
      entry.kind === 'trap' && entry.id === trapId);
    if (occupant) return { roomId: room.id, occupant };
  }
  return undefined;
}

function eventPayload(event: { payload: unknown }): Record<string, unknown> {
  return typeof event.payload === 'object' && event.payload !== null ? event.payload as Record<string, unknown> : {};
}

function trapTriggered(campaign: Campaign, report: TrapLossReport): boolean {
  const snapshot = campaign.encounter?.trapSnapshot?.find(entry => entry.id === report.trapId);
  if (!snapshot) return false;
  return campaign.encounter!.world.events.some(event => event.type === 'TRAP_TRIGGERED' &&
    eventPayload(event).roomId === snapshot.roomId && eventPayload(event).trapId === snapshot.trapId);
}

export function reconcileCampaignLosses(state: GameState, campaign: Campaign): void {
  const report = campaign.lossReport;
  if (!report) return;
  const source = domainState(state, campaign.from);
  const target = domainState(state, campaign.to);
  for (const previous of report.units) {
    const unit = source.dungeon.slaves.get(previous.unitId);
    if (!unit) throw new Error('Unité de campagne introuvable.');
    updateUnitReport(previous, unitReport(source, campaign.from, unit, campaign));
  }
  for (const previous of report.defenders) {
    const slave = target.dungeon.slaves.get(previous.unitId);
    if (slave) updateUnitReport(previous, unitReport(target, campaign.to, slave, campaign));
    else {
      previous.hpAfter = 0;
      previous.status = 'disparu';
      previous.recoveryRequired = true;
      previous.equipmentAfter = [];
    }
  }
  for (const previous of report.monsters) {
    const current = findMonster(target.dungeon, previous.monsterId);
    previous.hpAfter = current?.occupant.hp ?? 0;
    previous.roomId = current?.roomId ?? previous.roomId;
    previous.recoveryRequired = previous.hpAfter < previous.maxHp || previous.hpAfter <= 0;
  }
  for (const previous of report.traps) {
    const current = findTrap(target.dungeon, previous.trapId);
    previous.armedAfter = current?.occupant.armed ?? false;
    previous.cooldownAfter = current?.occupant.cooldownUntilTick ?? previous.cooldownBefore;
    previous.triggered = trapTriggered(campaign, previous);
    previous.repairRequired = !previous.armedAfter || previous.cooldownAfter > 0 || previous.triggered;
  }
  for (const previous of report.structures) {
    const room = target.dungeon.rooms.get(previous.roomId);
    previous.tierAfter = room?.tier ?? previous.tierBefore;
    previous.damaged = previous.tierAfter < previous.tierBefore;
  }
  const sourceResource = resourceReport(source, campaign.from, campaign.supply);
  const targetResource = resourceReport(target, campaign.to, 0);
  updateResourceReport(report.resources.find(entry => entry.domainId === campaign.from)!, sourceResource);
  updateResourceReport(report.resources.find(entry => entry.domainId === campaign.to)!, targetResource);
  const sourceInventory = inventoryQuantities(source);
  const targetInventory = inventoryQuantities(target);
  for (const previous of report.consumables) {
    previous.after = (sourceInventory.get(previous.itemId) ?? 0) + (targetInventory.get(previous.itemId) ?? 0);
    previous.consumed = 0;
  }
  for (const equipment of report.equipment) {
    const unitReport = [...report.units, ...report.defenders].find(entry => entry.unitId === equipment.unitId);
    equipment.after = [...(unitReport?.equipmentAfter ?? [])];
    equipment.lost = equipment.before.filter(itemId => !equipment.after.includes(itemId));
  }
  report.resolvedAt = state.versus?.resolved ?? report.resolvedAt;
  report.recoveryRequired = [...report.units, ...report.defenders].some(entry => entry.recoveryRequired) ||
    report.monsters.some(entry => entry.recoveryRequired) || report.traps.some(entry => entry.repairRequired) ||
    report.structures.some(entry => entry.damaged);
}

function replaceMap<T>(target: Map<string, T>, source: Map<string, T>): void {
  target.clear();
  for (const [id, value] of source) target.set(id, structuredClone(value));
}

function syncBattleActors(dungeon: Dungeon, campaign: Campaign): void {
  const battle = campaign.encounter?.raid.battle;
  if (!battle) return;
  const tick = campaign.encounter!.world.tick;
  for (const actor of battle.actors) {
    if (actor.kind === 'monster') {
      const current = findMonster(dungeon, actor.id);
      if (current) {
        current.occupant.hp = actor.hp;
        current.occupant.effects = actor.statuses.filter(status => status.remainingLordTurns === undefined && status.endsAt > tick);
      }
    } else if (actor.kind === 'ally') {
      const slave = dungeon.slaves.get(actor.id);
      if (slave) {
        slave.raidHp = actor.hp;
        slave.raidMaxHp = actor.maxHp;
      }
    }
  }
}

export function reconcileEncounter(target: GameState, campaign: Campaign): void {
  const encounter = campaign.encounter;
  if (!encounter) return;
  const combat = encounter.combatDungeon;
  if (combat) {
    for (const snapshot of encounter.trapSnapshot ?? []) {
      const current = findTrap(combat, snapshot.id);
      const triggered = encounter.world.events.some(event => event.type === 'TRAP_TRIGGERED' &&
        eventPayload(event).roomId === snapshot.roomId && eventPayload(event).trapId === snapshot.trapId);
      if (current && !triggered) {
        current.occupant.armed = snapshot.armed;
        current.occupant.cooldownUntilTick = snapshot.cooldownUntilTick;
        current.occupant.lastTriggeredRaiderId = snapshot.lastTriggeredRaiderId;
      }
    }
    syncBattleActors(combat, campaign);
    replaceMap(target.dungeon.rooms, combat.rooms);
    replaceMap(target.dungeon.slaves, combat.slaves);
    target.dungeon.monsterReserve = structuredClone(combat.monsterReserve ?? []);
  } else {
    syncBattleActors(target.dungeon, campaign);
    for (const initial of encounter.defenders ?? []) {
      const slave = initial.id === undefined ? undefined : target.dungeon.slaves.get(initial.id);
      if (!slave) continue;
      const current = encounter.raid.allies.find(ally => ally.id === initial.id) ??
        encounter.raid.battle?.actors.find(actor => actor.kind === 'ally' && actor.id === initial.id);
      slave.raidHp = current?.hp ?? 0;
      slave.raidMaxHp = current?.maxHp ?? slave.raidMaxHp ?? slaveMaxHp(slave);
    }
  }
  for (const slave of target.dungeon.slaves.values()) {
    const maxHp = slave.raidMaxHp ?? slaveMaxHp(slave);
    slave.raidMaxHp = maxHp;
    slave.raidHp ??= maxHp;
  }
}

export function trapSnapshots(dungeon: Dungeon): TrapCombatSnapshot[] {
  return [...dungeon.rooms.values()].flatMap(room => room.occupants.flatMap((occupant): TrapCombatSnapshot[] =>
    occupant.kind === 'trap' ? [{
      id: occupant.id,
      roomId: room.id,
      trapId: occupant.trapId,
      armed: occupant.armed,
      cooldownUntilTick: occupant.cooldownUntilTick,
      lastTriggeredRaiderId: occupant.lastTriggeredRaiderId,
    }] : []));
}
