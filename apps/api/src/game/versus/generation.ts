import { initCore } from './core.js';
import type { GameState } from '../state/types.js';
import { SeededRandom } from '../../../../../packages/sim/src/index.js';
import { WORLD_PLACES, HOME } from '../../../../../packages/content/src/worldMap.js';
import { raiderRoster } from '../raid/profileRegistry.js';
import { registerCharacter, createCharacterForSlave } from '../systems/characterRegistry.js';
import { createRegistry, registerDomain } from './registry.js';
import { withDomain } from './types.js';
import { enableWorkforce } from '../workforce/schedule.js';
import { applyRoomAction } from '../commands/rooms.js';
import { placeUnlocked } from '../world/rules.js';
import { TUTORIAL_START_GOLD } from '../state/definitions.js';
import { missionMinute } from '../missions/engine.js';

export function sites(state: GameState) {
  return WORLD_PLACES.filter(p => p.kind === 'village' && placeUnlocked(state.surface, p.id));
}

export function generate(state: GameState, seed: number, count: number, gold = TUTORIAL_START_GOLD) {
  const available = sites(state);
  if (state.versus || !Number.isInteger(count) || count < 1 || count > available.length) throw new Error('Configuration régionale invalide.');
  const world = createRegistry(seed);
  const rng = new SeededRandom(seed);
  const pick = <T>(list: readonly T[]) => list[Math.floor(rng.next() * list.length)]!;
  const home = state.dungeon.id;
  world.territories.set(HOME, { owner: home, control: home, influence: [home] });
  world.known.set(home, [home]);
  world.resolved = missionMinute(state.day, state.city.minuteOfDay);
  for (let i = 0; i < count; i++) {
    const site = available.splice(available.indexOf(pick(available)), 1)[0]!;
    const id = 'rival-' + site.id;
    const domain = registerDomain(state, world, id, site.id, gold);
    const master = state.dungeon.characters.get(domain.master)!;
    const profile = pick(raiderRoster).profile;
    const temperament = pick(['prudent', 'ambitieux', 'marchand']);
    master.personality.temperament = temperament;
    master.identity.name = profile.title + ' des abords de ' + site.name;
    master.identity.portrait = master.identity.appearance.portrait = profile.image;
    domain.player.name = master.identity.name;
    domain.dungeon.name = 'Fort de ' + site.name;
    world.territories.set(site.id, { owner: id, control: id, influence: [id] });
    world.known.set(id, [id]);
    withDomain(state, domain, local => {
      for (let n = 0; n < 2; n++) {
        const { profile, sheet } = pick(raiderRoster);
        const characterId = id + '-resident-' + n;
        const slave = {
          id: characterId + '-sheet', characterId, dungeonId: id, roomId: null, assignedAt: null,
          name: profile.title + ' ' + (n + 1), portrait: profile.image, stats: { ...sheet.stats },
          skills: { ...sheet.skills }, level: sheet.level, experience: sheet.experience, archetypeId: sheet.archetypeId,
          charm: sheet.stats.charm, obedience: 0, corruption: 0, fatigue: 0, job: 'idle' as const,
        };
        const person = createCharacterForSlave(slave, { id: characterId, type: 'unique', status: 'resident',
          day: state.day, event: 'encounter', description: domain.dungeon.name });
        person.affiliations = [id];
        registerCharacter(state.dungeon, person);
        local.dungeon.slaves.set(slave.id, slave);
      }
      enableWorkforce(local);
      applyRoomAction(local, 'floor-1', 'place-trap', { occupantId: 'snare' });
      applyRoomAction(local, 'floor-2', 'place-monster', { occupantId: pick(['goblin-guard', 'stone-sentinel']) });
    });
  }
  state.versus = world;
  initCore(state, home, state.floorRoomIds.at(-1)!, 'you');
  for (const domain of world.domains.values()) initCore(state, domain.dungeon.id, domain.floorRoomIds.at(-1)!, domain.master);
  return world;
}
