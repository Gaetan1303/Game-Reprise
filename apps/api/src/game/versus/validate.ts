import type { GameState } from '../state/types.js';
import { missionMinute } from '../missions/engine.js';
import { validateWorkforce } from '../workforce/validate.js';
import { campaignUnits, localState } from './types.js';
import { MAX_RAIDER_GROUP_SIZE } from '../../../../../packages/domain/src/invasion.js';
import { RAW_MATERIAL_IDS, dungeonMaterials } from '../systems/materials.js';
import { WORLD_PLACES, HOME } from '../../../../../packages/content/src/worldMap.js';

function requireValid(value: unknown): asserts value {
  if (!value) throw new Error('Référence régionale invalide.');
}

export function validateRegion(state: GameState) {
  const world = state.versus;
  if (!world) return;
  const home = state.dungeon.id;
  const ids = new Set([home, ...world.domains.keys()]);
  const maxTime = missionMinute(state.day, state.city.minuteOfDay);
  requireValid(Number.isSafeInteger(world.resolved) && world.resolved >= 0 && world.resolved <= maxTime);
  requireValid(world.territories instanceof Map && world.known instanceof Map && world.cores instanceof Map && world.scouts instanceof Map);
  requireValid(Array.isArray(world.convoys) && Array.isArray(world.campaigns) && Array.isArray(world.treaties));
  const seen = new Set<string>();
  const checkId = (id: string) => {
    requireValid(typeof id === 'string' && id && !seen.has(id));
    seen.add(id);
  };
  for (const [id, domain] of world.domains) {
    requireValid(Number.isSafeInteger(domain.sequence) && domain.sequence >= 0);
    requireValid(domain.dungeon.slaves instanceof Map && domain.dungeon.rooms instanceof Map && domain.buildings instanceof Map);
    requireValid(domain.dungeon.ledger.every(e => typeof e.delta === 'bigint'));
    requireValid(domain.domainInventory.stacks.every(s => Number.isSafeInteger(s.quantity) && s.quantity > 0));
    requireValid(domain.dungeon.materials === dungeonMaterials(localState(state, domain)));
    requireValid(domain.dungeon.slaves.size === new Set([...domain.dungeon.slaves.values()].map(s => s.id)).size);
    requireValid([...domain.dungeon.rooms.values()].every(r => r.dungeonId === id));
    requireValid([...domain.dungeon.slaves.values()].every(s => s.characterId && state.dungeon.characters.get(s.characterId)?.affiliations.includes(id)));
    validateWorkforce(localState(state, domain));
  }
  if (!world.territories.size && !world.cores.size && world.domains.size && [...world.domains.values()].every(d => !d.dungeon.workforce)) return;
  requireValid(world.territories.size === ids.size && world.known.size === ids.size && world.cores.size === ids.size);
  for (const id of ids) {
    const domain = world.domains.get(id);
    const site = domain?.site ?? HOME;
    const territory = world.territories.get(site);
    requireValid(WORLD_PLACES.some(p => p.id === site && (id === home || p.kind === 'village' && !p.locked)));
    requireValid(territory?.owner === id && ids.has(territory.control) && territory.influence.every(k => ids.has(k)));
    const known = world.known.get(id);
    requireValid(known?.includes(id) && known.every(k => ids.has(k)));
    const core = world.cores.get(id);
    requireValid(core && core.authority === (domain?.master ?? 'you') &&
      ['active', 'affaibli', 'conteste', 'scelle', 'rompu', 'restauration'].includes(core.link) &&
      ['protected', 'exposed', 'reached', 'contested', 'occupied', 'damaged', 'repairing', 'restored', 'destroyed'].includes(core.physical) &&
      (domain?.floorRoomIds ?? state.floorRoomIds).includes(core.room));
    requireValid(core.physicalHistory === undefined || (Array.isArray(core.physicalHistory) && core.physicalHistory.every(transition =>
      transition && typeof transition.cause === 'string' && Number.isSafeInteger(transition.at) &&
      ['protected', 'exposed', 'reached', 'contested', 'occupied', 'damaged', 'repairing', 'restored', 'destroyed'].includes(transition.from) &&
      ['protected', 'exposed', 'reached', 'contested', 'occupied', 'damaged', 'repairing', 'restored', 'destroyed'].includes(transition.to))));
  }
  if (world.emptySites !== undefined) {
    requireValid(world.emptySites instanceof Set);
    for (const target of world.emptySites) {
      requireValid(!world.territories.has(target) && WORLD_PLACES.some(p => p.id === target && p.kind === 'village'));
    }
  }
  for (const [mission, target] of world.scouts) {
    requireValid(WORLD_PLACES.some(p => p.id === target && p.kind === 'village') && state.missions?.missions.some(m => m.id === mission && m.kind === 'local-recon'));
  }
  for (const treaty of world.treaties) {
    checkId(treaty.id);
    requireValid(treaty.parties.length === 2 && treaty.parties[0] !== treaty.parties[1] && treaty.parties.every(id => ids.has(id)));
    requireValid(['trade', 'alliance', 'truce'].includes(treaty.kind) && typeof treaty.active === 'boolean');
  }
  for (const convoy of world.convoys) {
    checkId(convoy.id);
    requireValid(ids.has(convoy.from) && ids.has(convoy.to) && convoy.from !== convoy.to && RAW_MATERIAL_IDS.includes(convoy.itemId));
    requireValid(Number.isSafeInteger(convoy.quantity) && convoy.quantity > 0 && Number.isSafeInteger(convoy.due) && convoy.due > 0);
    requireValid(convoy.delivered === undefined || convoy.delivered >= convoy.due && convoy.delivered <= world.resolved);
  }
  const busy = new Set<string>();
  for (const campaign of world.campaigns) {
    checkId(campaign.id);
    requireValid(ids.has(campaign.from) && ids.has(campaign.to) && campaign.from !== campaign.to);
    requireValid(Number.isSafeInteger(campaign.due) && campaign.due > 0 && Number.isSafeInteger(campaign.supply) && campaign.supply > 0);
    const source = world.domains.get(campaign.from)?.dungeon ?? state.dungeon;
    const units = campaignUnits(campaign);
    requireValid(Array.isArray(units) && units[0] === campaign.unit && units.length <= MAX_RAIDER_GROUP_SIZE &&
      new Set(units).size === units.length && units.every(id => typeof id === 'string' && id));
    if (!campaign.result) {
      requireValid(units.every(id => source.slaves.get(id)?.mobilized === campaign.id) &&
        !busy.has(campaign.from) && !busy.has(campaign.to));
      busy.add(campaign.from);
      busy.add(campaign.to);
    }
    if (campaign.encounter) {
      const raid = campaign.encounter.raid;
      const rooms = world.domains.get(campaign.to)?.dungeon.rooms ?? state.dungeon.rooms;
      const actors = [raid.raider, ...raid.reinforcements ?? []];
      requireValid(actors.length === units.length && units.every(id => actors.some(actor => actor.id === id)));
      requireValid(actors.every(actor => actor.hp >= 0 && actor.hp <= actor.maxHp) &&
        raid.roomIds.every(id => rooms.has(id)) && campaign.encounter.steps <= 1024);
      if (raid.battle && !campaign.result) {
        const battle = raid.battle;
        requireValid(raid.military && raid.lordAway && !battle.outcome &&
          battle.turnOrder[battle.turnIndex] === battle.activeActorId && units.includes(battle.activeActorId!) &&
          battle.actors.some(actor => actor.id === battle.activeActorId && actor.side === 'invader' && actor.hp > 0));
        requireValid(battle.actors.every(actor => actor.side !== 'invader' || units.includes(actor.id)));
      }
      if (campaign.encounter.combatDungeon) {
        const combat = campaign.encounter.combatDungeon;
        requireValid(combat.rooms instanceof Map && combat.slaves instanceof Map &&
          [...combat.rooms.keys()].every(id => rooms.has(id)));
      }
      requireValid(campaign.encounter.trapSnapshot === undefined || Array.isArray(campaign.encounter.trapSnapshot));
      requireValid(campaign.encounter.defenders === undefined || Array.isArray(campaign.encounter.defenders));
    }
    if (campaign.lossReport) {
      const report = campaign.lossReport;
      requireValid(report.campaignId === campaign.id && Number.isSafeInteger(report.resolvedAt) &&
        Array.isArray(report.units) && Array.isArray(report.defenders) && Array.isArray(report.monsters) &&
        Array.isArray(report.equipment) && Array.isArray(report.consumables) && Array.isArray(report.traps) &&
        Array.isArray(report.structures) && Array.isArray(report.resources) && typeof report.recoveryRequired === 'boolean');
      requireValid(report.units.length === units.length && report.units.every((entry, index) => entry.unitId === units[index]));
    }
  }
  for (const dungeon of [state.dungeon, ...[...world.domains.values()].map(d => d.dungeon)]) {
    for (const unit of dungeon.slaves.values()) {
      if (unit.mobilized) requireValid(world.campaigns.some(c => c.id === unit.mobilized && c.from === dungeon.id && campaignUnits(c).includes(unit.id) && !c.result));
    }
  }
}
