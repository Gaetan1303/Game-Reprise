import { planConflict, settleCampaigns } from './campaign.js';
import { settleDiplomacy } from './diplomacy.js';
import type { GameState } from '../state/types.js';
import { buildingFor } from '../../../../../packages/content/src/crafting.js';
import { craftingRecipeFor } from '../../../../../packages/content/src/craftingCatalog.js';
import { buildingQuote } from '../systems/workshop.js';
import { domainCraftingQuote } from '../systems/crafting.js';
import { constructBuildingCommand } from '../commands/workshop.js';
import { scheduleCommand } from '../workforce/schedule.js';
import { syncWorkforce } from '../workforce/clock.js';
import { missionMinute } from '../missions/engine.js';
import { withDomain, type Domain } from './types.js';
import { recoverDefenders, resolveBuildings, settleEconomy } from '../systems/daySystem.js';
import { CITY_CLOCK_OPEN_MINUTE } from '../../../../../packages/domain/src/city.js';

export function decide(local: GameState, domain: Domain) {
  const orders = local.dungeon.workforce!.orders;
  if (orders.some(o => o.status !== 'done' && o.status !== 'cancelled')) return;
  const temperament = local.dungeon.characters.get(domain.master)!.personality.temperament;
  const target = temperament === 'prudent' ? 'storeroom' : 'quarry';
  for (const id of ['workshop', target]) {
    const quote = buildingQuote(local, buildingFor(id)!);
    if (quote.level || quote.reason) continue;
    constructBuildingCommand(local, { buildingId: id }, 'construct-building');
    return;
  }
  const recipe = craftingRecipeFor('forge-iron-ingot')!;
  if (domain.craftingHistory.length === 0 && domainCraftingQuote(local, recipe, true).available) {
    scheduleCommand(local, { version: local.dungeon.version, recipeId: recipe.id, quantity: 1 }, 'workforce-craft');
  }
}

export function advanceDomains(state: GameState) {
  const world = state.versus;
  if (!world || state.activeRaid) return;
  const end = missionMinute(state.day, state.city.minuteOfDay);
  if (end <= world.resolved) return;
  const base = missionMinute(state.day, 0);
  world.resolved = Math.max(world.resolved, base + CITY_CLOCK_OPEN_MINUTE);
  state.city.minuteOfDay = world.resolved - base;
  planConflict(state);
  while (world.resolved < end) {
    const deadlines = [...world.campaigns.filter(c => !c.result).map(c => c.due),
      ...world.convoys.filter(c => !c.delivered).map(c => c.due)];
    const next = Math.min(end, ...deadlines.filter(d => d > world.resolved));
    state.city.minuteOfDay = next - base;
    for (const domain of world.domains.values()) {
      withDomain(state, domain, local => {
        const minute = local.city.minuteOfDay;
        local.city.minuteOfDay = Math.max(CITY_CLOCK_OPEN_MINUTE, world.resolved - missionMinute(state.day, 0));
        if (!domain.direct && (local.city.minuteOfDay === CITY_CLOCK_OPEN_MINUTE || !domain.dungeon.workforce!.orders.length)) decide(local, domain);
        local.city.minuteOfDay = minute;
        syncWorkforce(local);
      });
    }
    world.resolved = next;
    settleDiplomacy(state);
    settleCampaigns(state);
    if (world.campaigns.some(c => c.manual && c.encounter && !c.result) && next < end) {
      throw new Error('Une invasion interrompt cette action. Avancez jusqu’à son échéance.');
    }
  }
}

export function closeDomains(state: GameState) {
  if (!state.versus) return;
  advanceDomains(state);
  for (const domain of state.versus.domains.values()) {
    withDomain(state, domain, local => {
      settleEconomy(local);
      recoverDefenders(local, { restoreMonsters: false });
      resolveBuildings(local);
    });
  }
}
