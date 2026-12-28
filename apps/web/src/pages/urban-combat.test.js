import { targetOptions } from '../ui/battle-feedback.js';
import { describe, expect, it, vi } from 'vitest';
import { renderUrbanCombat, renderUrbanCompanionSelect } from './urban-combat.js';

vi.mock('../ui/dom.js', () => {
  function createElement(tag, className, text = '') {
    return { tag, className, textContent: text, children: [], attributes: {},
      append(...children) { this.children.push(...children); },
      setAttribute(key, value) { this.attributes[key] = value; },
    };
  }
  return { createElement, createHeading: (title, subtitle) => {
    const heading = createElement('header'); heading.append(createElement('h2', undefined, title), createElement('p', undefined, subtitle)); return heading;
  } };
});
vi.mock('../ui/portrait.js', () => ({ createPortrait: ({ alt }) => ({ tag: 'img', textContent: alt, children: [] }) }));

const flatten = node => [node, ...(node.children ?? []).flatMap(flatten)];

describe('écran de combat urbain', () => {
  it('place le héros et son esclave à gauche, le PNJ à droite, avec actions réelles', () => {
    const action = { id: 'urban-action', label: 'Fuir', enabled: true };
    const urban = { npcId: 'villageoise', companionId: 'slave-1', locationId: 'city-streets', witnesses: 3,
      hero: { name: 'You', energy: 2, mana: 3 },
      battle: { round: 1, activeActorId: 'lord', turnOrder: ['lord', 'slave-1', 'npc-villageoise'], actors: [
        { id: 'slave-1', name: 'Nina', hp: 30, maxHp: 40, statuses: [] },
        { id: 'npc-villageoise', name: 'Villageoise', hp: 60, maxHp: 60, statuses: [] },
      ] }, result: null, actions: [action], log: ['Début du combat'] };
    const renderAction = vi.fn(item => ({ tag: 'button', textContent: item.label, children: [] }));
    const screen = renderUrbanCombat(urban, renderAction);
    const arena = flatten(screen).find(node => node.className === 'urban-arena');
    expect(flatten(arena.children[0]).map(node => node.textContent)).toContain('Nina');
    expect(flatten(arena.children[2]).map(node => node.textContent)).toContain('Villageoise');
    expect(flatten(screen).find(node => node.attributes?.['aria-current'] === 'step').textContent).toContain('You');
    urban.battle.activeActorId = 'slave-1';
    urban.battle.round++;
    const next = flatten(renderUrbanCombat(urban, renderAction));
    expect(next.find(node => node.attributes?.['aria-current'] === 'step').textContent).toContain('Nina');
    expect(next.some(node => node.textContent.includes('Tour 2'))).toBe(true);
    expect(renderAction.mock.calls[0][0]).toBe(action);
    expect(flatten(screen).some(node => node.textContent === 'Journal du combat')).toBe(true);
  });

  it('confirme les décisions physiques et présente une offre distincte après LUST', () => {
    const battle = { actors: [], turnOrder: [], round: 1 };
    const urban = { phase: 'awaiting-resolution', result: 'victory', battle, hero: { name: 'You' }, log: [] };
    const render = action => ({ textContent: action.label, children: [] });
    const actions = ['Capturer', 'Éliminer'].map(label => ({ id: 'urban-resolve', label }));
    const hp = flatten(renderUrbanCombat({ ...urban, detail: 'hp-victory', actions }, render));
    expect(hp.filter(n => n.textContent === 'Confirmer ce choix définitif ?')).toHaveLength(2);
    const lust = flatten(renderUrbanCombat({ ...urban, detail: 'lust-victory', actions: [{ id: 'urban-resolve', label: 'Décliner' }] }, render));
    expect(lust.some(n => n.textContent === 'Décliner')).toBe(true);
    expect(lust.some(n => n.textContent?.includes('volontaire'))).toBe(true);
  });

  it('ne propose que les accompagnateurs disponibles', () => {
    const renderAction = vi.fn(item => ({ tag: 'button', textContent: item.label, children: [] }));
    renderUrbanCompanionSelect({ urbanCompanions: [{ id: 'a', name: 'Nina', available: true, selected: true }, { id: 'b', name: 'Luna', available: false, selected: false }] }, renderAction);
    expect(renderAction.mock.calls.map(([item]) => item.enabled)).toEqual([true, false]);
  });
});

it('ne propose que les cibles autorisées par les commandes du serveur', () => {
  const choices = targetOptions([
    { enabled: false, payload: { targetId: 'x', target: 'Interdit' } },
    { enabled: true, payload: { targetId: 'a' } },
    { enabled: true, payload: { targetId: 'a' } },
  ], [{ id: 'a', name: 'Nina' }]);
  expect([...choices]).toEqual([['a','Nina']]);
});
