import { CITY_MAX_SEEDS, clampIndicator } from '../../../../../packages/domain/src/city.js';
import { NTR_TUNING, type NpcBondChain } from '../../../../../packages/lust/src/index.js';
import { SeededRandom } from '../../../../../packages/sim/src/index.js';
import { ensureCityState, pushCityLog } from '../city/state.js';
import type { GameState } from '../state/types.js';

/**
 * Résolution journalière de la rupture psychique :
 * - chaque PNJ dont la psyché est brisée peut produire une graine de corruption ;
 * - chaque membre du clergé corrompu célèbre la messe noire (chaos en hausse,
 *   religion en baisse) et tente de corrompre les autres membres de l'Église,
 *   dont la psyché se fissure à leur tour (propagation).
 * Tirage déterministe : une seule graine RNG par jour, ordre stable du catalogue.
 */
export function resolveNpcPsycheDay(state: GameState, chain: NpcBondChain): void {
  const tuning = NTR_TUNING.psyche;
  const city = ensureCityState(state);
  const rng = new SeededRandom(0x70706379 + Math.imul(state.day, 104_729));
  const dead = new Set(chain.snapshot().deadIds);
  const corruptedToday: string[] = [];
  for (const npcId of chain.npcIds()) {
    const npc = chain.entity(npcId);
    if (dead.has(npcId)) continue;
    const bond = chain.state(npcId);
    const broken = (bond.psycheBrokenAtDay ?? null) !== null;

    // Psyché brisée : la cible produit plus facilement une graine de corruption.
    if (broken && rng.next() * 100 < tuning.seedChancePerDay && city.seeds.length < CITY_MAX_SEEDS) {
      const id = `seed-npc-${npcId}-${state.day}`;
      if (!city.seeds.some((seed) => seed.id === id)) {
        city.seeds.push({ id, plantedDay: state.day, status: 'dormant' });
        pushCityLog(city, state.day, 'chaos', `« ${npc.name} », brisée, laisse s'échapper une graine de corruption.`, state.nextId);
      }
    }

    // Messe noire : chaos en hausse, religion en baisse, propagation au clergé.
    if (bond.corrupted === true) {
      city.chaosBp = Math.min(10_000, city.chaosBp + tuning.blackMassChaosBp);
      city.religion = clampIndicator(city.religion - tuning.blackMassReligionLoss);
      pushCityLog(city, state.day, 'chaos', `Messe noire célébrée par « ${npc.name} » : la ville tremble, l'Aube Blanche faiblit.`, state.nextId);
      for (const otherId of chain.npcIds()) {
        if (otherId === npcId || dead.has(otherId)) continue;
        const other = chain.entity(otherId);
        const otherBond = chain.state(otherId);
        if (other.oath !== 'church' || otherBond.corrupted === true) continue;
        if (rng.next() * 100 < tuning.propagateChance) {
          otherBond.psyche = Math.min(tuning.brokenAt, (otherBond.psyche ?? 0) + tuning.propagateHit);
          if (otherBond.psyche >= tuning.brokenAt && (otherBond.psycheBrokenAtDay ?? null) === null) {
            otherBond.psycheBrokenAtDay = state.day;
            pushCityLog(city, state.day, 'chaos', `La psyché de « ${other.name} » cède sous les sermons de « ${npc.name} ».`, state.nextId);
          }
          if ((otherBond.psycheBrokenAtDay ?? null) !== null && rng.next() * 100 < tuning.propagateCorruptChance) {
            otherBond.corrupted = true;
            otherBond.corruptedAtDay = state.day;
            corruptedToday.push(`${other.name} (par « ${npc.name} »)`);
          }
        }
      }
    }
  }
  for (const entry of corruptedToday) {
    pushCityLog(city, state.day, 'chaos', `${entry} rejoint la messe noire.`, state.nextId);
  }
}
