import { describe, expect, it } from 'vitest';
import { NTR_TUNING, type NpcEntity } from '../src/bond.js';
import { makeChain, MIRI } from './fixtures/npcs.js';
import { INFILTRATION_APPROACH, INFILTRATION_OUTCOME, INFILTRATION_TENSION } from '../src/npc/infiltrationLines.js';

function prepare(chain: ReturnType<typeof makeChain>, npcId: string): void {
  chain.state(npcId).attachment = 80;
  chain.hypnotize(npcId, { heroMent: 10, tick: 0, roll: 0 });
}

/** Variante de Miri avec son détenteur en ville : suspicion +25. */
const MIRI_HOLDERS_TOWN: NpcEntity = { ...MIRI, id: 'mira', name: 'Mira', holderPresent: true, essential: false };

describe('infiltration', () => {
  it('refuse sous 75 d\u2019attachement', () => {
    const chain = makeChain();
    chain.state('lys').attachment = 74;
    chain.hypnotize('lys', { heroMent: 10, tick: 0, roll: 0 });
    expect(() => chain.infiltrate('lys', { action: 'trap', roll: 0 }))
      .toThrow(/75 d'attachement/);
  });

  it('refuse sans emprise préalable, même à 100 d\u2019attachement', () => {
    const chain = makeChain();
    chain.state('lys').attachment = 100;
    expect(() => chain.infiltrate('lys', { action: 'trap', roll: 0 }))
      .toThrow(/jamais subi d'emprise/);
  });

  it('coûte de la discrétion par action et monte la suspicion de 15', () => {
    const chain = makeChain();
    prepare(chain, 'lys');
    const result = chain.infiltrate('lys', { action: 'trap', roll: 0 });
    expect(result.discretionCost).toBe(10);
    expect(result.discretion).toBe(90);
    expect(result.suspicion).toBe(15);
    expect(result.infiltrated).toBe(true);
    expect(chain.state('lys').allegiance).toBe('contested');
    expect(chain.journal.at(-1)?.type).toBe('NPC_INFILTRATED');
  });

  it('monte la suspicion de 25 quand le détenteur est en ville', () => {
    const chain = makeChain();
    chain.register(MIRI_HOLDERS_TOWN);
    prepare(chain, 'mira');
    const result = chain.infiltrate('mira', { action: 'trap', roll: 0 });
    expect(result.suspicion).toBe(25);
  });

  it('à suspicion 100 : NPC_BLOWN, convoitise −20, infiltration annulée, rien d\u2019autre', () => {
    const chain = makeChain();
    prepare(chain, 'lys');
    chain.state('lys').convoitise = 40;
    chain.state('lys').suspicion = 95;
    chain.journal.length = 0;
    const blown = chain.infiltrate('lys', { action: 'trap', roll: 0 });
    expect(blown.blown).toBe(true);
    expect(blown.infiltrated).toBe(false);
    expect(chain.state('lys').infiltrated).toBe(false);
    expect(chain.state('lys').convoitise).toBe(20);
    expect(chain.state('lys').suspicion).toBe(NTR_TUNING.infiltration.blownAt);
    expect(chain.state('lys').attachment).toBe(80);
    expect(chain.journal).toHaveLength(1);
    expect(chain.journal[0]!.type).toBe('NPC_BLOWN');
  });

  it('bloque toute action à discrétion 0 jusqu\u2019au repos d\u2019un jour', () => {
    const chain = makeChain();
    prepare(chain, 'lys');
    chain.state('lys').discretion = 0;
    expect(() => chain.infiltrate('lys', { action: 'trap', roll: 0 })).toThrow(/Discrétion épuisée/);
    chain.rollDay(2);
    const result = chain.infiltrate('lys', { action: 'trap', roll: 0 });
    expect(result.discretion).toBe(90);
  });

  it('applique le bonus du nœud envy.mirror.infiltration sans jamais débloquer quoi que ce soit', () => {
    const chain = makeChain({ settings: { envyInfiltrationRank: 3 } });
    prepare(chain, 'lys');
    const result = chain.infiltrate('lys', { action: 'open-gate', roll: 0 });
    expect(result.discretionCost).toBe(20); // 25 − 20 % (arrondi au-dessus)
    const chainOver = makeChain({ settings: { envyInfiltrationRank: 9 } });
    prepare(chainOver, 'lys');
    expect(chainOver.infiltrate('lys', { action: 'open-gate', roll: 0 }).discretionCost).toBe(20);
    const chainNoNode = makeChain({ settings: { envyInfiltrationRank: 0 } });
    prepare(chainNoNode, 'lys');
    expect(chainNoNode.infiltrate('lys', { action: 'open-gate', roll: 0 }).discretionCost).toBe(25);
  });
});

describe('franchissement de la suspicion', () => {
  it('un franchissement de blownAt en un coup clampe à 100 et publie un seul NPC_BLOWN', () => {
    const chain = makeChain();
    chain.register(MIRI_HOLDERS_TOWN);
    prepare(chain, 'mira');
    chain.state('mira').suspicion = 90;
    chain.journal.length = 0;
    const result = chain.infiltrate('mira', { action: 'trap', roll: 0 });
    expect(result.blown).toBe(true);
    expect(chain.state('mira').suspicion).toBe(NTR_TUNING.infiltration.blownAt);
    expect(chain.journal.filter((event) => event.type === 'NPC_BLOWN')).toHaveLength(1);
  });
});

describe('infiltration : dialogues', () => {
  it('une réussite renvoie une scène propre à l’action, plus la tension, et `line` en est la jonction', () => {
    const chain = makeChain();
    prepare(chain, 'lys');
    const result = chain.infiltrate('lys', { action: 'charm-guard', roll: 0.3 });
    expect(result.lines).toHaveLength(3);
    expect(INFILTRATION_APPROACH['charm-guard']).toContain(result.lines[0]);
    expect(INFILTRATION_OUTCOME['charm-guard'].success.absent).toContain(result.lines[1]);
    expect(INFILTRATION_TENSION.calm).toContain(result.lines[2]);
    expect(result.line).toBe(result.lines.join(' '));
  });

  it('les actions ne partagent pas leurs répliques d’issue', () => {
    const outcomes = new Set<string>();
    for (const action of ['trap', 'charm-guard', 'delay-patrol', 'open-gate'] as const) {
      const chain = makeChain();
      prepare(chain, 'lys');
      outcomes.add(chain.infiltrate('lys', { action, roll: 0 }).lines[1]!);
    }
    expect(outcomes.size).toBe(4);
  });

  it('détenteur en ville : la scène vient du jeu « présent »', () => {
    const chain = makeChain();
    chain.register(MIRI_HOLDERS_TOWN);
    prepare(chain, 'mira');
    const result = chain.infiltrate('mira', { action: 'open-gate', roll: 0 });
    expect(INFILTRATION_OUTCOME['open-gate'].success.present).toContain(result.lines[1]);
  });

  it('grillé : scène de deux lignes issue du jeu « blown », sans ligne de tension', () => {
    const chain = makeChain();
    chain.register(MIRI_HOLDERS_TOWN);
    prepare(chain, 'mira');
    chain.state('mira').suspicion = 80;
    const result = chain.infiltrate('mira', { action: 'trap', roll: 0 });
    expect(result.blown).toBe(true);
    expect(result.lines).toHaveLength(2);
    expect(INFILTRATION_OUTCOME.trap.blown.present).toContain(result.lines[1]);
  });

  it('la tension monte avec la suspicion accumulée entre deux infiltrations', () => {
    const chain = makeChain();
    prepare(chain, 'lys');
    const first = chain.infiltrate('lys', { action: 'trap', roll: 0 });
    chain.state('lys').suspicion = 60;
    const later = chain.infiltrate('lys', { action: 'trap', roll: 0 });
    expect(INFILTRATION_TENSION.calm).toContain(first.lines[2]);
    expect(INFILTRATION_TENSION.edge).toContain(later.lines[2]);
  });
});
