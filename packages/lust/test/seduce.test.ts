import { describe, expect, it } from 'vitest';
import { NTR_TUNING, stageFor } from '../src/bond.js';
import { makeChain } from './fixtures/npcs.js';

describe('séduction', () => {
  it('clamp la chance entre 15 et 90 même avec un CHA extrême', () => {
    const chain = makeChain();
    chain.setDay(1);
    const low = chain.seduce('sylas', { heroCha: 0, roll: 0.999 }); // serment + rang, sous le plancher
    expect(low.chance).toBe(NTR_TUNING.seduce.minChance);
    const chainHigh = makeChain();
    const high = chainHigh.seduce('lys', { heroCha: 100, gift: true, teteATete: true, roll: 0 });
    expect(high.chance).toBe(NTR_TUNING.seduce.maxChance);
  });

  it('applique les mods : cadeau, tête-à-tête, détenteur, rang, serment, palier', () => {
    const chain = makeChain();
    expect(chain.seduce('lys', { heroCha: 10, roll: 0 }).chance).toBe(55);
    expect(chain.seduce('lys', { heroCha: 10, gift: true, teteATete: true, roll: 0 }).chance).toBe(75);
    expect(chain.seduce('kael', { heroCha: 10, roll: 0 }).chance).toBe(39); // CHA −2 → −6, rang 5 → −10
    expect(chain.seduce('sylas', { heroCha: 10, roll: 0 }).chance).toBe(31); // serment −20, rang 4 → −10
    expect(chain.seduce('miri', { heroCha: 10, roll: 0 }).chance).toBe(52); // détenteur absent : pas de −15
  });

  it('plafonne le gain quotidien à 12 et refuse ensuite explicitement', () => {
    const chain = makeChain();
    const first = chain.seduce('lys', { heroCha: 40, roll: 0 });
    expect(first.delta).toBe(12); // 8 + CHA/4 = 18, tronqué au plafond
    expect(() => chain.seduce('lys', { heroCha: 40, roll: 0 })).toThrow(/Plafond quotidien/);
    expect(chain.state('lys').attachment).toBe(12);
    chain.rollDay(2);
    const second = chain.seduce('lys', { heroCha: 40, roll: 0 });
    expect(second.delta).toBe(12);
    expect(chain.state('lys').attachment).toBe(24);
  });

  it('retire 2 en cas d\u2019échec et maintient curious au minimum si déjà rencontrée', () => {
    const chain = makeChain();
    const fail = chain.seduce('lys', { heroCha: 0, roll: 0.999 });
    expect(fail.success).toBe(false);
    expect(chain.state('lys').attachment).toBe(0); // rien à perdre
    chain.state('lys').attachment = 27;
    const fail2 = chain.seduce('lys', { heroCha: 0, roll: 0.999 });
    expect(fail2.delta).toBe(-2);
    expect(fail2.attachment).toBe(25); // palier curious maintenu
    expect(stageFor(fail2.attachment).id).toBe('curious');
  });

  it('applique la décroissance quotidienne hors visite et l\u2019humiliation publique', () => {
    const chain = makeChain();
    chain.state('lys').attachment = 40;
    chain.rollDay(2); // visite aujourd'hui : pas de décroissance ? si, rollDay sans visite précédente
    expect(chain.state('lys').attachment).toBe(39);
    chain.humiliate('lys');
    expect(chain.state('lys').attachment).toBe(34);
  });

  it('publie NPC_SEDUCED dans le journal du domaine avec le quadruplet imposé', () => {
    const chain = makeChain();
    chain.seduce('lys', { heroCha: 40, roll: 0 });
    const event = chain.journal.at(-1)!;
    expect(event.type).toBe('NPC_SEDUCED');
    expect(event.npcId).toBe('lys');
    expect(event.holderId).toBeNull();
    expect(event.day).toBe(1);
    expect(event.delta).toBe(12);
  });

  it('affiche la chance par action quand les stats de You sont fournies', () => {
    const chain = makeChain({ hero: { cha: 10, ment: 10 } });
    const dto = chain.dto('lys');
    const seduceAction = dto.actions.find((action) => action.id === 'seduce')!;
    expect(seduceAction.chance).toBe(55);
    const hypnosisAction = dto.actions.find((action) => action.id === 'hypnotize')!;
    expect(hypnosisAction.chance).toBe(55);
  });
});

describe('humiliation publique', () => {
  it('ne descend pas sous le plancher du palier courant et le dit explicitement', () => {
    const chain = makeChain();
    chain.state('lys').attachment = 27; // palier curious : plancher 25
    expect(chain.humiliate('lys')).toBe(2);
    expect(chain.state('lys').attachment).toBe(25);
    expect(() => chain.humiliate('lys')).toThrow(/plancher/i);
    const view = chain.dto('lys').actions.find((action) => action.id === 'humiliate');
    expect(view?.enabled).toBe(false);
    expect(view?.why).toMatch(/plancher/i);
  });

  it('reste disponible au-dessus du plancher et expose l\u2019action sur la fiche', () => {
    const chain = makeChain();
    chain.state('lys').attachment = 40;
    const view = chain.dto('lys').actions.find((action) => action.id === 'humiliate');
    expect(view?.enabled).toBe(true);
    expect(chain.humiliate('lys')).toBe(NTR_TUNING.seduce.humiliationLoss);
    expect(chain.state('lys').attachment).toBe(35);
  });
});
