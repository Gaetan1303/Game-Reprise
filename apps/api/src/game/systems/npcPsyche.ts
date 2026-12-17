import { CITY_MAX_SEEDS, clampIndicator } from '../../../../../packages/domain/src/city.js';
import { NTR_TUNING, type NpcBondChain } from '../../../../../packages/lust/src/index.js';
import { cityChannelRandom, plantableSeedCount } from '../../../../../packages/sim/src/index.js';
import { applyChaosDelta } from '../city/lifecycle.js';
import { ensureCityState, pushCityLog } from '../city/state.js';
import type { GameState } from '../state/types.js';

/**
 * Résolution journalière de la rupture psychique :
 * - chaque PNJ dont la psyché est brisée peut produire une graine de corruption ;
 * - chaque membre du clergé corrompu célèbre la messe noire (chaos en hausse,
 *   religion en baisse) et tente de corrompre les autres membres de l'Église,
 *   dont la psyché se fissure à leur tour (propagation).
 *
 * Règles d'ordre : seules les célébrantes présentes à l'aube célèbrent aujourd'hui ;
 * une PNJ corrompue pendant la journée célèbre à partir de demain, quel que soit son
 * rang dans le catalogue. Le chaos passe par `applyChaosDelta` (stages et mode à jour)
 * et la journée produit un seul journal de messe noire, pour ne pas saturer l'historique.
 * Sans effet dans une ville déjà gouvernée. `rng` est injectable pour les tests.
 */
export function resolveNpcPsycheDay(
  state: GameState,
  chain: NpcBondChain,
  rng?: () => number,
): void {
  const tuning = NTR_TUNING.psyche;
  const city = ensureCityState(state);
  if (city.mode === 'governed' || city.mode === 'contested') return;
  const roll = rng ?? cityChannelRandom(city, 'npc-psyche', state.day);
  city.rngCounter += 1;

  const dead = new Set(chain.snapshot().deadIds);
  const living = chain.npcIds().filter((npcId) => !dead.has(npcId));
  // Photographie de l'aube : qui célèbre aujourd'hui, qui peut encore être contaminée.
  const celebrants = living.filter((npcId) => chain.state(npcId).corrupted === true);

  // 1. Psyché brisée : la cible produit plus facilement une graine de corruption.
  for (const npcId of living) {
    const bond = chain.state(npcId);
    if ((bond.psycheBrokenAtDay ?? null) === null) continue;
    if (roll() * 100 >= tuning.seedChancePerDay) continue;
    // Même règle de capacité que le joueur : les graines purifiées ne comptent pas.
    if (plantableSeedCount(city.seeds) >= CITY_MAX_SEEDS) continue;
    const id = `seed-npc-${npcId}-${state.day}`;
    if (city.seeds.some((seed) => seed.id === id)) continue;
    city.seeds.push({ id, plantedDay: state.day, status: 'dormant' });
    pushCityLog(city, state.day, 'chaos', `« ${chain.entity(npcId).name} », brisée, laisse s'échapper une graine de corruption.`, state.nextId);
  }

  // 2. Messe noire : une seule application de chaos, un seul journal.
  if (celebrants.length > 0) {
    const chaosBp = celebrants.length * tuning.blackMassChaosBp;
    const religionLoss = celebrants.length * tuning.blackMassReligionLoss;
    const applied = applyChaosDelta(state, city, chaosBp);
    city.religion = clampIndicator(city.religion - religionLoss);
    const names = celebrants.map((npcId) => `« ${chain.entity(npcId).name} »`).join(', ');
    pushCityLog(
      city,
      state.day,
      'chaos',
      `Messe noire célébrée par ${names} : chaos +${(applied / 100).toFixed(2)} %, l'Aube Blanche faiblit (religion −${religionLoss}).`,
      state.nextId,
    );
  }

  // 3. Propagation : les célébrantes de l'aube contaminent le clergé encore sain.
  const newlyCorrupted: string[] = [];
  for (const sourceId of celebrants) {
    for (const targetId of living) {
      if (targetId === sourceId) continue;
      const target = chain.state(targetId);
      if (chain.entity(targetId).oath !== 'church' || target.corrupted === true) continue;
      if (roll() * 100 >= tuning.propagateChance) continue;
      target.psyche = Math.min(tuning.brokenAt, (target.psyche ?? 0) + tuning.propagateHit);
      if (target.psyche >= tuning.brokenAt && (target.psycheBrokenAtDay ?? null) === null) {
        target.psycheBrokenAtDay = state.day;
        pushCityLog(city, state.day, 'chaos', `La psyché de « ${chain.entity(targetId).name} » cède sous les sermons de « ${chain.entity(sourceId).name} ».`, state.nextId);
      }
      if ((target.psycheBrokenAtDay ?? null) !== null && roll() * 100 < tuning.propagateCorruptChance) {
        target.corrupted = true;
        target.corruptedAtDay = state.day;
        newlyCorrupted.push(`${chain.entity(targetId).name} (par « ${chain.entity(sourceId).name} »)`);
      }
    }
  }
  for (const entry of newlyCorrupted) {
    pushCityLog(city, state.day, 'chaos', `${entry} rejoint la messe noire ; elle célébrera dès demain.`, state.nextId);
  }
}
