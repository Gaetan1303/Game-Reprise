import type { NpcEntity } from '../../src/bond.js';
import { NpcBondChain } from '../../src/npc/index.js';

/** Détenteur du lien initial (amant de Miri, cible du break yandere). */
export const HOLDER_ID = 'joran';

/** PNJ volable : adulte, sans serment, rang modeste, détenteur absent de la ville. */
export const LYS: NpcEntity = Object.freeze({
  id: 'lys',
  name: 'Lys',
  adult: true,
  cha: 10,
  ment: 10,
  rank: 2,
  oath: null,
  factionId: 'guild',
  holderId: null,
  holderPresent: false,
  essential: false,
  questActive: false,
});

/** PNJ non volable : essentiel, aucune quête active. */
export const KAEL: NpcEntity = Object.freeze({
  id: 'kael',
  name: 'Kael',
  adult: true,
  cha: 12,
  ment: 16,
  rank: 5,
  oath: null,
  factionId: 'crown',
  holderId: null,
  holderPresent: false,
  essential: true,
  questActive: false,
});

/** PNJ sous serment (Église) : essentiel, séduction fortement pénalisée. */
export const SYLAS: NpcEntity = Object.freeze({
  id: 'sylas',
  name: 'Frère Sylas',
  adult: true,
  cha: 8,
  ment: 18,
  rank: 4,
  oath: 'church',
  factionId: 'church',
  holderId: null,
  holderPresent: false,
  essential: true,
  questActive: false,
});

/** PNJ essentiel à détenteur absent : séduction possible, vol refusé hors quête. */
export const MIRI: NpcEntity = Object.freeze({
  id: 'miri',
  name: 'Miri',
  adult: true,
  cha: 11,
  ment: 12,
  rank: 3,
  oath: null,
  factionId: 'guild',
  holderId: HOLDER_ID,
  holderPresent: false,
  essential: true,
  questActive: false,
});

/** PNJ essentiel supplémentaire (serment Couronne) pour le test des vols hors quête. */
export const VAELEN: NpcEntity = Object.freeze({
  id: 'vaelen',
  name: 'Vaelen',
  adult: true,
  cha: 13,
  ment: 14,
  rank: 6,
  oath: 'crown',
  factionId: 'crown',
  holderId: null,
  holderPresent: false,
  essential: true,
  questActive: false,
});

export const ESSENTIALS: readonly NpcEntity[] = Object.freeze([KAEL, VAELEN, SYLAS, MIRI]);

/** Chaîne prête à l'emploi avec les quatre fixtures enregistrées. */
export function makeChain(options: ConstructorParameters<typeof NpcBondChain>[0] = {}): NpcBondChain {
  const chain = new NpcBondChain(options);
  chain.register(LYS);
  chain.register(KAEL);
  chain.register(SYLAS);
  chain.register(MIRI);
  chain.register(VAELEN);
  return chain;
}
