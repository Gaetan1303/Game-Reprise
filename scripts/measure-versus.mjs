import { createGameState, applyGlobalAction, exportSave, restoreSave } from '../build/apps/api/src/gameState.js';
import { generate } from '../build/apps/api/src/game/versus/generation.js';
import { registerDomain } from '../build/apps/api/src/game/versus/registry.js';
import { advanceDomains, closeDomains } from '../build/apps/api/src/game/versus/economy.js';
import { mobilize } from '../build/apps/api/src/game/versus/campaign.js';
import { contact } from '../build/apps/api/src/game/versus/diplomacy.js';
import { prepare, autoResolve } from '../build/apps/api/src/game/versus/battle.js';
import { slaveAlly } from '../build/apps/api/src/game/systems/allies.js';
import { versusDto } from '../build/apps/api/src/game/versus/dto.js';
import { withDomain } from '../build/apps/api/src/game/versus/types.js';
import { enableWorkforce } from '../build/apps/api/src/game/workforce/schedule.js';
import { cpus, totalmem, platform } from 'node:os';

const seed = 77;
function game() {
  const state = createGameState();
  state.setupComplete = true;
  state.onboardingStage = 'day-one';
  return state;
}
const state = game();
const world = generate(state, seed, 2);
const [a, b] = [...world.domains.values()];
const from = a.dungeon.id;
const to = b.dungeon.id;
const summarize = d => ({ id: d.dungeon.id, gold: String(d.dungeon.gold), stock: d.dungeon.materials,
  population: d.dungeon.slaves.size, forces: [...d.dungeon.slaves.values()].map(s => ({ id: s.id, hp: slaveAlly(s).hp })),
  defenses: [...d.dungeon.rooms.values()].flatMap(r => r.occupants.map(o => o.kind === 'monster' ? [o.monsterId, o.hp] : o.kind)) });
const initial = [a, b].map(summarize);
contact(state, from, to);
const campaign = mobilize(state, from, to, [...a.dungeon.slaves.keys()][0], false);
state.city.minuteOfDay += 240;
advanceDomains(state);
console.log(JSON.stringify({ seed, version: world.version, initial, supply: campaign.supply, history: campaign.history,
  events: campaign.encounter.world.events.map(e => e.type), result: campaign.result, outcome: campaign.outcome,
  final: [a, b].map(summarize), control: world.territories.get(b.site).control }));
console.log(platform(), cpus()[0].model, totalmem(), process.version);
const time = fn => {
  const start = performance.now();
  fn();
  return performance.now() - start;
};
for (const size of [1, 3, 10, 25, 50]) {
  const samples = [];
  for (let n = 0; n < 7; n++) {
    const current = game();
    if (size > 1) {
      const area = generate(current, seed, 2);
      const template = [...area.domains.values()][0];
      // Charge synthétique hors carte, sans réutiliser les identités ni les comptes.
      for (let i = 3; i < size; i++) {
        const id = 'stress-' + i;
        const d = registerDomain(current, area, id, template.site, 2450n);
        for (const original of template.dungeon.slaves.values()) {
          const s = structuredClone(original);
          s.id = id + '-' + s.id;
          s.characterId = id + '-' + s.characterId;
          s.dungeonId = id;
          d.dungeon.slaves.set(s.id, s);
          const person = structuredClone(current.dungeon.characters.get(original.characterId));
          person.id = s.characterId;
          person.affiliations = [id];
          current.dungeon.characters.set(person.id, person);
        }
        withDomain(current, d, enableWorkforce);
      }
    }
    const command = time(() => applyGlobalAction(current, 'open-world-map'));
    const dto = time(() => versusDto(current));
    current.city.minuteOfDay = 1200;
    const day = time(() => closeDomains(current));
    const saved = exportSave(current);
    const load = size <= 3 ? time(() => restoreSave(current, saved)) : null;
    const actor = slaveAlly(current.dungeon.slaves.get('slave-1'));
    const encounter = prepare(current, actor, seed);
    const battle = time(() => autoResolve(current, encounter));
    samples.push([day, process.memoryUsage().heapUsed, Buffer.byteLength(saved), load, command, battle, dto]);
  }
  console.log(size, samples[0].map((x, i) => x === null ? '—' : samples.slice(2).map(s => s[i]).sort((a, b) => a - b)[2].toFixed(3)).join(' '));
}
