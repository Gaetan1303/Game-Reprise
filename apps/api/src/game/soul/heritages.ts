import type { SoulPathId } from '../../../../../packages/content/src/soul.js';
import type { GameState } from '../state/types.js';
import type { MissionKind } from '../missions/engine.js';
import { pathOf } from './architecture.js';

/**
 * Héritages (voies d'âme) : chaque voie ayant au moins un pouvoir actif dans
 * `state.player.soul.active` applique son couple bonus/malus. Les effets se
 * cumulent de façon multiplicative entre voies actives (ex. Dominateur
 * draconique +10 % et Tisseur du Voile −10 % sur les attaques ordonnées aux
 * monstres → ×1,10 × 0,90 = ×0,99). Retirer le dernier pouvoir actif d'une
 * voie supprime immédiatement ses effets.
 */
export type HeritageEffectKey =
  | 'control-spell-power'
  | 'hero-physical-damage'
  | 'commanded-monster-damage'
  | 'captive-healing-cost'
  | 'ally-healing-received'
  | 'heal-shield-power'
  | 'trap-damage'
  | 'runic-trap-power'
  | 'spectral-summon-damage'
  | 'espionage-success'
  | 'crafting-material-cost'
  | 'void-spell-damage';

/** Effets par voie, en pourcentage (flat pour `espionage-success`, en points). */
const HERITAGE_EFFECTS: Readonly<Record<SoulPathId, Partial<Record<HeritageEffectKey, number>>>> = Object.freeze({
  mind: { 'control-spell-power': 15, 'hero-physical-damage': -15 },
  beasts: {
    'hero-physical-damage': 15,
    'commanded-monster-damage': 10,
    'captive-healing-cost': -15,
    'control-spell-power': -15,
  },
  blood: { 'ally-healing-received': 15, 'trap-damage': -15 },
  souls: { 'spectral-summon-damage': 15, 'hero-physical-damage': -10 },
  laws: { 'runic-trap-power': 15, 'hero-physical-damage': -10 },
  shadows: { 'espionage-success': 10, 'commanded-monster-damage': -10 },
  surface: { 'crafting-material-cost': -15, 'control-spell-power': -10 },
  void: { 'void-spell-damage': 15, 'heal-shield-power': -15 },
});

/** Clés à valeur plate (points), exclues des multiplicateurs en pourcentage. */
const FLAT_KEYS: ReadonlySet<HeritageEffectKey> = new Set<HeritageEffectKey>(['espionage-success']);

/** Voies d'âme actuellement actives (au moins un pouvoir actif), sans doublon. */
export function activeHeritagePaths(state: Pick<GameState, 'player'>): SoulPathId[] {
  const paths: SoulPathId[] = [];
  for (const powerId of state.player.soul.active) {
    const path = pathOf(powerId) as SoulPathId;
    if (!paths.includes(path)) paths.push(path);
  }
  return paths;
}

/** Produit des pourcentages d'héritage pour une clé donnée (1 si aucune voie). */
export function heritageMultiplier(state: Pick<GameState, 'player'>, key: HeritageEffectKey): number {
  if (FLAT_KEYS.has(key)) return 1;
  let multiplier = 1;
  for (const path of activeHeritagePaths(state)) {
    const percent = HERITAGE_EFFECTS[path][key];
    if (percent !== undefined) multiplier *= 1 + percent / 100;
  }
  return multiplier;
}

/** Contribution en points de pourcentage du produit des héritages (0 si neutre). */
export function heritagePercentBonus(state: Pick<GameState, 'player'>, key: HeritageEffectKey): number {
  return (heritageMultiplier(state, key) - 1) * 100;
}

/** Bonus plat (points) cumulé des héritages pour une clé donnée. */
export function heritageFlatBonus(state: Pick<GameState, 'player'>, key: HeritageEffectKey): number {
  let bonus = 0;
  for (const path of activeHeritagePaths(state)) {
    const value = HERITAGE_EFFECTS[path][key];
    if (value !== undefined) bonus += value;
  }
  return bonus;
}

/**
 * Missions considérées comme de l'espionnage pour le Tisseur du Voile :
 * observation, enquête, infiltration et contre-espionnage urbains.
 * (Arbitrage : le vol `urban-steal` relève du crime, pas de l'espionnage.)
 */
const ESPIONAGE_MISSION_KINDS: ReadonlySet<MissionKind> = new Set<MissionKind>([
  'urban-observe',
  'urban-investigate',
  'urban-infiltrate',
  'counterintel',
]);

/** Bonus de réussite (points) du Tisseur du Voile sur les missions d'espionnage. */
export function heritageMissionSuccessBonus(state: Pick<GameState, 'player'>, kind: MissionKind): number {
  if (!ESPIONAGE_MISSION_KINDS.has(kind)) return 0;
  return heritageFlatBonus(state, 'espionage-success');
}

/** Modificateurs de combat transmis au BattleSim (monstres ordonnés, invocations). */
export function heritageBattleModifiers(state: Pick<GameState, 'player'>): {
  commandedMonsterDamageMultiplier: number;
  spectralSummonDamageMultiplier: number;
} {
  return {
    commandedMonsterDamageMultiplier: heritageMultiplier(state, 'commanded-monster-damage'),
    spectralSummonDamageMultiplier: heritageMultiplier(state, 'spectral-summon-damage'),
  };
}

/** Coût en matériaux réduit par l'héritage (jamais gratuit : minimum 1). */
export function heritageMaterialCost(state: Pick<GameState, 'player'>, cost: number): number {
  return Math.max(1, Math.floor(cost * heritageMultiplier(state, 'crafting-material-cost')));
}
