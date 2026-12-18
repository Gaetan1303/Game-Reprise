import { describe, expect, it } from 'vitest';
import {
  BOND_STAGES,
  canSteal,
  NTR_TUNING,
  requireAdult,
  stageFor,
  stageIndexFor,
  type NpcEntity,
} from '../src/bond.js';
import { NPC_BEATS, STAGE_LINES } from '../src/npc/catalogue.js';
import { KAEL, LYS, makeChain } from './fixtures/npcs.js';

const NON_ADULT: NpcEntity = {
  id: 'kid',
  name: 'Sans nom',
  adult: false,
  cha: 10,
  ment: 10,
  rank: 1,
  oath: null,
  factionId: null,
  holderId: null,
  holderPresent: false,
  essential: false,
  questActive: false,
};

describe('paliers de lien', () => {
  it('expose cinq paliers avec leurs seuils et leurs drapeaux', () => {
    expect(BOND_STAGES.map((stage) => stage.id)).toEqual([
      'neutral', 'curious', 'attracted', 'in_love', 'yandere',
    ]);
    expect(BOND_STAGES.map((stage) => stage.attachmentMin)).toEqual([0, 25, 50, 75, 100]);
    expect(stageFor(0).allowsLust).toBe(false);
    expect(stageFor(49).allowsLust).toBe(false);
    expect(stageFor(50).allowsLust).toBe(true);
    expect(stageFor(75).allowsInfiltration).toBe(true);
    expect(stageFor(100).allowsGeass).toBe(true);
    expect(stageFor(100).yandere).toBe(true);
  });

  it('place le palier courant', () => {
    expect(stageFor(24).id).toBe('neutral');
    expect(stageFor(74).id).toBe('attracted');
    expect(stageIndexFor(74)).toBe(2);
  });

  it('gèle les singletons et remplit les pools par le catalogue', () => {
    expect(Object.isFrozen(BOND_STAGES[3])).toBe(true);
    expect(BOND_STAGES[1].lines).toEqual([...STAGE_LINES.curious]);
    expect(BOND_STAGES[4].lines).toContain('Elle a gardé le couteau. Elle dit que c’était pour toi.');
  });

  it('écrit les beats de scène en données, avec tag et coût COH', () => {
    expect(NPC_BEATS.rencontre.tag).toBe('gaze');
    expect(NPC_BEATS.seduction.tag).toBe('voice');
    expect(NPC_BEATS.hypnose.tag).toBe('oral');
    expect(NPC_BEATS.infiltration.tag).toBe('infiltration');
    expect(NPC_BEATS.geass.tag).toBe('ntr');
    expect(NPC_BEATS.break.tag).toBe('correction');
    expect(NPC_BEATS.satisfy.tag).toBe('ntr');
    expect(Object.entries(NPC_BEATS).every(([kind, beat]) => kind === 'satisfy' || beat.cohCost > 0)).toBe(true);
  });

  it('regroupe tous les seuils dans un seul objet de tuning gelé', () => {
    expect(Object.isFrozen(NTR_TUNING)).toBe(true);
    expect(NTR_TUNING.seduce.minChance).toBe(15);
    expect(NTR_TUNING.hypnosis.maxChance).toBe(100);
  });
});

describe('garde-fou adulte', () => {
  it('refuse explicitement toute action sur une entité sans adult: true', () => {
    expect(() => requireAdult(NON_ADULT)).toThrow(/pas marquée adulte/);
    const chain = makeChain();
    expect(() => chain.register(NON_ADULT)).toThrow(/pas marquée adulte/);
    expect(chain.dto('lys').actions.every((action) => action.enabled === false || action.id !== '')).toBe(true);
  });
});

describe('réglage NTR désactivé', () => {
  it('coupe la chaîne et la remplace par le recrutement par dette', () => {
    const chain = makeChain({ settings: { ntrEnabled: false } });
    expect(() => chain.seduce('lys', { heroCha: 30, roll: 0 })).toThrow(/désactivé/);
    expect(() => chain.hypnotize('lys', { heroMent: 30, tick: 0, roll: 0 })).toThrow(/désactivé/);
    expect(() => chain.geass('lys', { coherence: 20, mana: 10, roll: 0 })).toThrow(/désactivé/);
    const recruited = chain.recruitByDette('lys');
    expect(recruited).toEqual({ npcId: 'lys', allegiance: 'hero', tag: 'dette' });
    expect(chain.dto('lys').stage).toBe('neutral');
    expect(chain.state('lys').attachment).toBe(0);
  });

  it('masque le recrutement par dette quand la chaîne est active', () => {
    const chain = makeChain();
    expect(() => chain.recruitByDette('lys')).toThrow(/actif/);
  });

  it('refuse explicitement un PNJ essentiel non volable hors quête', () => {
    expect(canSteal(KAEL)).toBe(false);
    expect(canSteal(LYS)).toBe(true);
  });
});

describe('décroissance quotidienne', () => {
  it('ne décroît pas l\u2019attachement d\u2019une PNJ brisée : le stade yandere tient', () => {
    const chain = makeChain();
    chain.state('miri').attachment = 100;
    chain.state('miri').brokenAtDay = 1;
    for (let day = 2; day <= 31; day += 1) chain.rollDay(day);
    expect(chain.state('miri').attachment).toBe(100);
    expect(chain.dto('miri').stage).toBe('yandere');
    expect(chain.dto('miri').satisfyRoute).toBe('love');
  });

  it('décroît toujours d\u2019un point par jour pour une PNJ non brisée non visitée', () => {
    const chain = makeChain();
    chain.state('lys').attachment = 60;
    chain.rollDay(2);
    expect(chain.state('lys').attachment).toBe(59);
  });
});
