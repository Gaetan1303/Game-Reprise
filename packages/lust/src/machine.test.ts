import { beforeEach, describe, expect, it } from 'vitest';
import { LustMachine } from './machine.js';
import { BROKEN, CALM, EDGING, HORNY } from './stages.js';

describe('LustMachine', () => {
  let machine: LustMachine;

  beforeEach(() => {
    machine = new LustMachine('Mira');
  });

  it('démarre calme à zéro', () => {
    expect(machine.value).toBe(0);
    expect(machine.state).toBe(CALM);
    expect(machine.captured).toBe(false);
  });

  it('franchit les paliers', () => {
    machine.add(50);
    expect(machine.state).toBe(HORNY);
    machine.add(25);
    expect(machine.state).toBe(EDGING);
    machine.add(25);
    expect(machine.state).toBe(BROKEN);
    expect(machine.captured).toBe(true);
  });

  it('le stade brisé s’affiche entre 90 et 99 sans capturer, la capture survient à 100', () => {
    machine.resync(95);
    expect(machine.state).toBe(BROKEN);
    expect(machine.captured).toBe(false);
    machine.add(10);
    expect(machine.captured).toBe(true);
  });

  it('ne dépasse jamais le maximum', () => {
    machine.add(500);
    expect(machine.value).toBe(100);
  });

  it('ignore un ajout négatif', () => {
    machine.add(10);
    machine.add(-40);
    expect(machine.value).toBe(10);
  });

  it('renvoie l’état avant et après', () => {
    machine.add(60);
    const change = machine.add(20, 0.5);
    expect(change.from).toBe(HORNY);
    expect(change.to).toBe(EDGING);
    expect(change.beat?.stage).toBe('horny');
  });

  it('le beat vient toujours du palier courant', () => {
    machine.add(80);
    expect(machine.add(0, 0.5).beat?.stage).toBe('edging');
  });

  it('plafonne les blessures', () => {
    for (let index = 0; index < 10; index += 1) machine.inflict(10, 100, 0.3);
    expect(machine.wounds).toHaveLength(4);
    expect(machine.inflict(10, 100, 0.3)).toBeNull();
  });

  it('accumule le saignement', () => {
    machine.inflict(60, 100, 0.1);
    machine.inflict(60, 100, 0.4);
    expect(machine.bleeding).toBe(4);
    expect(machine.bleedTick()).toBe(4);
  });

  it('la ligne de gore suit le palier', () => {
    machine.add(80);
    const wound = machine.inflict(60, 100, 0.2)!;
    expect(machine.goreLine(wound)).not.toBe(CALM.describeGore(wound, 0));
  });

  it('reset vide tout', () => {
    machine.add(100);
    machine.inflict(60, 100, 0.2);
    machine.reset();
    expect(machine.value).toBe(0);
    expect(machine.wounds).toHaveLength(0);
  });

  it('resync réaligne la valeur sans toucher aux blessures ni au saignement', () => {
    machine.add(40);
    machine.inflict(60, 100, 0.2);
    const bleedingBefore = machine.bleeding;
    machine.resync(25);
    expect(machine.value).toBe(25);
    expect(machine.wounds).toHaveLength(1);
    expect(machine.bleeding).toBe(bleedingBefore);
  });

  it('resync borne la valeur au maximum', () => {
    machine.resync(500);
    expect(machine.value).toBe(100);
  });

  it('refuse un maximum invalide', () => {
    expect(() => new LustMachine('X', 0)).toThrow(RangeError);
  });
});
