/**
 * Character Core : socle structurel commun aux trois familles de personnages
 * (Raiders uniques, PNJ, Esclaves). Les résolveurs métier restent spécialisés
 * (raid, chaîne NTR, domesticité) ; ce module ne fixe que les champs communs
 * (identité, faction, assets, statistiques) et des adaptateurs de lecture
 * purs. Aucune écriture, aucune fusion de comportements, aucun identifiant
 * réécrit.
 */

import type { Character, Slave } from './models.js';

/** Identité minimale partagée : un id stable, un nom, un garde-fou d'âge. */
export interface CharacterIdentity {
  readonly id: string;
  readonly name: string;
  readonly adult: boolean;
}

/** Assets visuels partagés : le portrait résolu (ou son absence assumée). */
export interface CharacterAssets {
  readonly portrait: string | null;
}

/**
 * Vue commune d'un personnage. Les statistiques restent un dictionnaire :
 * chaque famille possède ses clés propres (FORCE/MENT des raiders, cha/ment/rank
 * des PNJ, métiers et lust des esclaves) que ce contrat ne normalise pas.
 */
export interface CharacterCore {
  readonly identity: CharacterIdentity;
  readonly factionId: string | null;
  readonly assets: CharacterAssets;
  readonly stats: Readonly<Record<string, number>>;
}

/** Structure minimale d'un PNJ : satisfaite par les entités du package lust et le catalogue content. */
export interface NpcLike extends CharacterIdentity {
  readonly factionId: string | null;
}

/** Vue en lecture seule d'un Character du registre central (raiders et uniques). */
export function characterCoreOf(character: Character): CharacterCore {
  return {
    identity: { id: character.id, name: character.identity.name, adult: character.adult },
    factionId: character.factionId,
    assets: { portrait: character.identity.portrait || null },
    stats: {},
  };
}

/**
 * Vue d'un esclave résident. La faction vit sur l'entrée du registre Character
 * référencée par `characterId` ; l'esclave seul n'en porte pas.
 */
export function slaveCoreOf(slave: Slave): CharacterCore {
  return {
    identity: { id: slave.id, name: slave.name, adult: true },
    factionId: null,
    assets: { portrait: slave.portrait ?? null },
    stats: { ...slave.stats },
  };
}

/**
 * Vue d'un PNJ : l'appelant fournit les statistiques du domaine présentateur
 * (cha, ment, rank…) car le package domain ne dépend pas de lust ni de content.
 */
export function npcCoreOf(npc: NpcLike, stats: Readonly<Record<string, number>>, portrait: string | null = null): CharacterCore {
  return {
    identity: { id: npc.id, name: npc.name, adult: npc.adult },
    factionId: npc.factionId,
    assets: { portrait },
    stats,
  };
}
