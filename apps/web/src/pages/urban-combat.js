import { createElement, createHeading } from '../ui/dom.js';
import { createPortrait } from '../ui/portrait.js';
import { renderRaidMeter } from '../ui/meters.js';
import { renderCommandDock } from '../ui/command-dock.js';

function fighter(actor, label, tick, activeId) {
  const card = createElement('article', 'urban-fighter');
  card.setAttribute('data-actor-id', actor.id ?? 'lord');
  if ((actor.id ?? 'lord') === activeId) card.setAttribute('aria-current', 'step');
  card.append(createPortrait({ src: actor.image ?? actor.portrait, alt: actor.name, className: 'urban-portrait', placeholder: 'Portrait indisponible' }));
  card.append(createElement('h3', undefined, actor.name), createElement('small', undefined, label));
  if (typeof actor.hp === 'number') {
    const hp = createElement('progress'); hp.max = actor.maxHp; hp.value = actor.hp;
    hp.setAttribute('aria-label', `PV de ${actor.name}`);
    card.append(createElement('span', undefined, `PV ${actor.hp}/${actor.maxHp}`), hp);
    if (typeof actor.lust === 'number') {
      card.append(renderRaidMeter({ label: 'Luxure', value: actor.lust, max: actor.maxLust, kind: 'lust' }));
    }
    if (actor.maxMana > 0) {
      card.append(renderRaidMeter({ label: 'Mana', value: actor.mana, max: actor.maxMana, kind: 'mana' }));
    }
  }
  if (typeof actor.energy === 'number') card.append(createElement('span', undefined, `Énergie ${actor.energy} · Mana ${actor.mana}`));
  if (actor.equipment?.length) card.append(createElement('small', 'urban-statuses', actor.equipment.map(item => item.title).join(' · ')));
  if (actor.statuses?.length) card.append(createElement('small', 'urban-statuses', actor.statuses.map(status => {
    const remaining = status.remainingLordTurns === undefined ? `${Math.max(0, status.endsAt - tick)} ticks` : `${status.remainingLordTurns} tours`;
    return [status.id, status.magnitude, remaining].filter(value => value != null).join(' · ');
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
  order.append(createElement('strong', undefined, 'Tour ' + urban.battle.round + ' · Initiative'));
  for (const id of urban.battle.turnOrder) {
    const actor = urban.battle.actors.find(item => item.id === id);
    const chip = createElement('span', `battle-order-chip${urban.battle.activeActorId === id ? ' battle-order-active' : ''}`, actor?.name ?? urban.hero.name);
    if (actor?.initiative != null) chip.textContent += ' · ' + actor.initiative;
    if (id === urban.battle.activeActorId) {
      chip.setAttribute('aria-current', 'step');
      chip.textContent += ' · actif';
    }
    order.append(chip);
  }
  section.append(order);
  const arena = createElement('div', 'urban-arena');
  const allies = createElement('div', 'urban-side');
  const heroActor = urban.battle.actors.find(actor => actor.id === urban.battle.lord?.id);
  const hero = heroActor ? { ...urban.hero, statuses: heroActor.statuses, resistances: heroActor.resistances } : urban.hero;
  allies.append(fighter(hero, 'Héros', urban.tick, urban.battle.activeActorId));
  if (slave) allies.append(fighter(slave, 'Esclave accompagnateur', urban.tick, urban.battle.activeActorId));
  const enemies = createElement('div', 'urban-side');
  if (npc) enemies.append(fighter(npc, urban.monsterId ? 'Monstre' : 'PNJ', urban.tick, urban.battle.activeActorId));
  arena.append(allies, createElement('strong', 'urban-versus', 'VS'), enemies);
  section.append(arena);
  if (urban.pact) {
    const stepLabel = { contract: 'Choix du contrat', scene: 'Choix de la scène de scellement', confirm: 'Confirmation du scellement' }[urban.pact.step] ?? '';
    const sealing = createElement('section', 'jrpg-panel pact-sealing');
    sealing.append(createElement('h3', undefined, 'Scellement du pacte'), createElement('p', 'muted', stepLabel));
    if (urban.pact.sceneKind === 'intimate') {
      sealing.append(createElement('p', 'muted', 'Scène intime : l’accord distinct du personnage est requis et enregistré côté serveur.'));
    } else if (urban.pact.sceneId) {
      sealing.append(createElement('p', undefined, 'Serment symbolique · lien scellé sans engagement intime.'));
    }
    section.append(sealing);
  }
  if (urban.result) section.append(createElement('p', 'battle-outcome', `Résolution : ${urban.result === 'victory' ? 'victoire' : urban.result === 'fled' ? 'fuite' : urban.result === 'defeat' ? 'défaite' : 'combat interrompu'}.`));
  if (urban.phase === 'awaiting-resolution') {
    section.append(createElement('p', 'jrpg-panel', urban.detail === 'hp-victory'
      ? 'Adversaire neutralisé. La capture prévoit un transfert à Helliyard et des soins avant le combat.'
      : 'Victoire LUST. Le recrutement volontaire passe par un pacte d’âme : scelle un pacte ou refuse.'));
  }

  const actions = createElement('div', 'jrpg-actions urban-actions');
  const categories = [
    { id: 'skills', title: 'Attaques', actions: [] },
    { id: 'spells', title: 'Magie', actions: [] },
    { id: 'command', title: 'Commandes', actions: [] },
    { id: 'lust', title: 'LUST', actions: [] },
    { id: 'items', title: 'Objets', actions: [] },
  ];
  const kinds = { attack: 'skills', 'simple-attack': 'skills', correction: 'skills', break: 'skills',
    'lust-impulse': 'lust', command: 'command', item: 'items' };
  const other = [];
  for (const action of urban.actions) {
    const kind = action.payload?.action;
    const id = kind === 'spell' ? (action.payload.effect === 'lust' ? 'lust' : 'spells') : kinds[kind];
    const category = action.id === 'urban-action' && categories.find(entry => entry.id === id);
    if (category) category.actions.push(action);
    else other.push(action);
  }
  if (categories.some(category => category.actions.length)) {
    actions.append(renderCommandDock(categories, createDungeonAction, urban.battle.actors));
  }
  for (const action of other) {
    const control = createDungeonAction(action);
    if (action.payload?.action === 'end-turn') control.classList.add('battle-end-turn');
    if (action.payload?.action === 'flee') control.classList.add('battle-flee');
    if (action.id === 'urban-resolve' && urban.detail === 'hp-victory') {
      const confirm = createElement('details', 'jrpg-panel');
      confirm.append(createElement('summary', undefined, action.label), createElement('p', undefined, 'Confirmer ce choix définitif ?'), control);
      actions.append(confirm);
    } else actions.append(control);
  }
  for (const power of urban.unavailablePowers ?? []) actions.append(createElement('small', 'muted', power.title + ' · ' + power.reason));
  const controls = createElement('div', 'urban-controls');
  controls.append(actions);
  const log = createElement('details', 'battle-journal-compact');
  log.open = true;
  log.append(createElement('summary', undefined, 'Journal du combat'));
  const list = createElement('ol', 'jrpg-log');
  list.append(...urban.log.slice(-100).map(line => createElement('li', undefined, line)));
  log.append(list);
  controls.append(log);
  section.append(controls);
  return section;
}

export function renderUrbanContracts(entries, renderAction) {
  const panel = createElement('section', 'jrpg-panel');
  panel.append(createElement('h3', undefined, 'Transferts et contrats'));
  for (const entry of entries) {
    const card = createElement('article', 'info-card');
    const status = entry.transfer === 'waiting' ? 'Transfert en attente' : entry.available ? 'Disponible' : 'Hébergé · indisponible';
    card.append(createElement('h4', undefined, entry.name + ' · ' + status));
    if (entry.role) card.append(createElement('p', undefined, [
      entry.active ? entry.role : 'Contrat rompu', 'Degré ' + entry.degree, entry.specialty + ' (verrouillé)',
      ...entry.secondary, entry.sin, entry.secondarySin,
    ].filter(Boolean).join(' · ')));
    if (entry.activity) card.append(createElement('p', undefined, 'Activité quotidienne · ' + entry.activity));
    if (entry.actions.length) card.append(createElement('p', undefined,
      'Accord volontaire sans coût. Spécialisation définitive. Une journée disponible fait progresser le contrat. Rupture définitive.'));
    for (const action of entry.actions) card.append(renderAction(action));
    panel.append(card);
  }
  return panel;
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
