import { activeHeritagePaths, heritageMultiplier, heritagePercentBonus } from '../soul/heritages.js';
import type { GameState } from '../state/types.js';

/**
 * Attaques universelles gratuites de You (0 mana, 0 énergie, 0 cohérence,
 * exactement une action). Les puissances sont calculées ici, côté serveur, à
 * partir des statistiques réelles du héros (`state.player.stats`) et des
 * héritages actifs ; les moteurs de combat n'appliquent aucun multiplicateur
 * supplémentaire, ce qui garantit l'absence de double bonus.
 *
 * Arbitrages documentés :
 * - Aucune clé d'héritage « dégâts magiques de You » n'existe (décision PR #46) :
 *   l'attaque magique applique donc la Magie brute, sans bonus ni malus d'héritage.
 * - En cas d'égalité Force/Magie, l'orientation vient de l'héritage actif
 *   (bêtes → physique, mental → magique) et reste physique à défaut.
 * - Le talent Péchés `sinCombatDamagePercent` n'est pas appliqué : aucun passif
 *   n'autorise explicitement à modifier les attaques universelles.
 * - La statistique offensive LUST retenue est Commandement (décision utilisateur) ;
 *   aucune clé d'héritage LUST n'existe, le bonus applicable est donc nul. La
 *   puissance LUST n'est pas assimilée à la puissance d'hypnose PNJ.
 */
export type SimpleAttackStyle = 'physical' | 'arcane';

export interface SimpleAttackProfile {
  /** Orientation de l'attaque (physique ou magique). */
  style: SimpleAttackStyle;
  statUsed: 'strength' | 'magic';
  statLabel: 'Force' | 'Magie';
  /** Valeur réelle de la statistique utilisée. */
  statValue: number;
  /** Bonus d'héritage applicable, en points de pourcentage (0 si neutre). */
  heritagePercent: number;
  /** Puissance brute transmise au moteur, héritage déjà appliqué. */
  power: number;
}

export function simpleAttackProfile(state: GameState): SimpleAttackProfile {
  const strength = state.player.stats.strength;
  const magic = state.player.stats.magic;
  let style: SimpleAttackStyle;
  let statUsed: 'strength' | 'magic';
  if (strength > magic) {
    style = 'physical';
    statUsed = 'strength';
  } else if (magic > strength) {
    style = 'arcane';
    statUsed = 'magic';
  } else {
    const paths = activeHeritagePaths(state);
    if (paths.includes('beasts')) {
      style = 'physical';
      statUsed = 'strength';
    } else if (paths.includes('mind')) {
      style = 'arcane';
      statUsed = 'magic';
    } else {
      style = 'physical';
      statUsed = 'strength';
    }
  }
  if (style === 'physical') {
    // Arrondi au centième pour éviter les artefacts binaires (1,15 → 15 %).
    const heritagePercent = Math.round(heritagePercentBonus(state, 'hero-physical-damage') * 100) / 100;
    return {
      style,
      statUsed,
      statLabel: 'Force',
      statValue: strength,
      heritagePercent,
      power: Math.round(strength * heritageMultiplier(state, 'hero-physical-damage')),
    };
  }
  return {
    style: 'arcane',
    statUsed: 'magic',
    statLabel: 'Magie',
    statValue: magic,
    heritagePercent: 0,
    power: magic,
  };
}

export interface LustImpulseProfile {
  statLabel: 'Commandement';
  /** Valeur réelle de la statistique offensive LUST. */
  statValue: number;
  /** Aucune clé d'héritage LUST n'existe : toujours 0 (voir arbitrage ci-dessus). */
  heritagePercent: number;
  /** Puissance brute transmise au moteur LUST. */
  power: number;
}

export function lustImpulseProfile(state: GameState): LustImpulseProfile {
  const statValue = state.player.stats.command;
  return {
    statLabel: 'Commandement',
    statValue,
    heritagePercent: 0,
    power: Math.max(1, Math.round(statValue)),
  };
}
