import { createElement, createHeading } from '../ui/dom.js';
import { createPortrait } from '../ui/portrait.js';
import { spellEffectText } from '../ui/battle-actions.js';

function fighter(actor, label, tick = 0) {
  const card = createElement('article', 'urban-fighter');
  card.append(createPortrait({ src: actor.image ?? actor.portrait, alt: actor.name, className: 'urban-portrait', placeholder: 'Portrait indisponible' }));
  card.append(createElement('h3', undefined, actor.name), createElement('small', undefined, label));
  if (typeof actor.hp === 'number') {
    const hp = createElement('progress'); hp.max = actor.maxHp; hp.value = actor.hp;
    hp.setAttribute('aria-label', `PV de ${actor.name}`);
    card.append(createElement('span', undefined, `PV ${actor.hp}/${actor.maxHp}`), hp);
    if (typeof actor.lust === 'number') card.append(createElement('span', undefined, `Luxure ${actor.lust}/${actor.maxLust}`));
  } else card.append(createElement('span', undefined, `Énergie ${actor.energy} · Mana ${actor.mana}`));
  if (actor.statuses?.length) card.append(createElement('small', 'urban-statuses', actor.statuses.map(status => {
    const remaining = status.remainingLordTurns === undefined ? `${Math.max(0, status.endsAt - tick)} ticks` : `${status.remainingLordTurns} tours`;
    return `${status.id} · ${remaining}`;
  }).join(' · ')));
  if (actor.resistances) card.append(createElement('small', 'urban-statuses',
    `Résistances · PV ${actor.resistances.damage} % · Luxure ${actor.resistances.lust} % · CTRL ${actor.resistances.control} %`));
  return card;
}

export function renderUrbanCombat(urban, createDungeonAction) {
  const section = createElement('section', 'jrpg-page urban-combat');
  const npc = urban.battle.actors.find(actor => actor.id === (urban.monsterId ? `monster-${urban.monsterId}` : `npc-${urban.npcId}`));
  const slave = urban.battle.actors.find(actor => actor.id === urban.companionId);
  section.append(createHeading(`Combat · ${urban.locationId}`, `Manche ${urban.battle.round} · ${urban.witnesses} témoin(s)`));
  const order = createElement('div', 'battle-turn-order');
  order.append(createElement('strong', undefined, 'Initiative'));
  for (const id of urban.battle.turnOrder) {
    const actor = urban.battle.actors.find(item => item.id === id);
    const chip = createElement('span', `battle-order-chip${urban.battle.activeActorId === id ? ' battle-order-active' : ''}`, actor?.name ?? urban.hero.name);
    order.append(chip);
  }
  section.append(order);
  const arena = createElement('div', 'urban-arena');
  const allies = createElement('div', 'urban-side');
  allies.append(fighter(urban.hero, 'Héros'));
  if (slave) allies.append(fighter(slave, 'Esclave accompagnateur', urban.tick));
  const enemies = createElement('div', 'urban-side');
  if (npc) enemies.append(fighter(npc, 'PNJ', urban.tick));
  arena.append(allies, createElement('strong', 'urban-versus', 'VS'), enemies);
  section.append(arena);
  if (urban.result) section.append(createElement('p', 'battle-outcome', `Résolution : ${urban.result === 'victory' ? 'victoire' : urban.result === 'fled' ? 'fuite' : urban.result === 'defeat' ? 'défaite' : 'combat interrompu'}.`));
  const actions = createElement('div', 'jrpg-actions urban-actions');
  for (const action of urban.actions) {
    const control = createDungeonAction(action);
    if (action.payload?.action === 'spell') {
      control.append(createElement('small', 'muted', `${spellEffectText(action.payload)} Cible · ${action.payload.target}. Recharge · ${action.payload.cooldownTicks} ticks.`));
    }
    actions.append(control);
  }
  section.append(actions);
  const log = createElement('details', 'battle-journal-compact');
  log.append(createElement('summary', undefined, 'Journal du combat'));
  const list = createElement('ol', 'jrpg-log');
  list.append(...urban.log.slice(-12).map(line => createElement('li', undefined, line)));
  log.append(list);
  section.append(log);
  return section;
}

export function renderUrbanCompanionSelect(dungeon, createDungeonAction) {
  const section = createElement('section', 'jrpg-panel urban-companions');
  section.append(createElement('h3', undefined, 'Accompagnateur pour la ville'));
  const actions = createElement('div', 'jrpg-actions');
  for (const slave of dungeon.urbanCompanions ?? []) {
    actions.append(createDungeonAction({ id: 'urban-select-companion', label: `${slave.selected ? '✓ ' : ''}${slave.name}`,
      enabled: slave.available, disabledReason: slave.available ? '' : 'Indisponible ou blessé', payload: { slaveId: slave.id } }));
  }
  if (actions.children.length === 0) section.append(createElement('p', 'muted', 'Aucun esclave disponible.'));
  else section.append(actions);
  return section;
}
