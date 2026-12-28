import { renderStatGrid } from './stat-grid.js';
import { renderPlayerResources } from './player-summary.js';
import { renderBattleActor, renderBattleLord } from './battle-unit.js';
import { renderBattleActions } from './battle-actions.js';

export function createCombatRenderer({ createElement, createDungeonAction }) {
  function battleOutcomeLabel(outcome) {
    if (outcome.type === 'room-cleared') {
      return 'La chambre est franchie : le raider s’enfonce dans votre donjon.';
    }
    if (outcome.type === 'raider-down') {
      return 'Le raider est à terre : capturez-le, asservissez-le ou faites-en un allié du donjon.';
    }
    if (outcome.type === 'raider-captured') {
      return 'Le raider a atteint sa LUXURE maximale : il peut être capturé et conduit dans les scènes de LUXURE.';
    }
    return 'Le combat s’éternise : le raider se retire de votre donjon.';
  }

  function renderBattle(battle, dungeon, slaves, journal, lustStage) {
    const { hero } = dungeon;
    const panel = createElement('div', 'battle-panel monster-combat-panel');
    const header = createElement('header', 'battle-hub-header');
    const identity = createElement('div');
    identity.append(createElement('p', 'eyebrow', 'Combat · Raiders'));
    identity.append(createElement('h3', 'battle-title', battle.roomTitle || 'Combat du donjon'));
    const activeActor = battle.activeActorId === battle.lord?.id
      ? battle.playerActionUsed
        ? 'Action utilisée'
        : `Intervention de ${hero?.name || 'votre héros'}`
      : battle.actors.find((actor) => actor.id === battle.activeActorId)?.name ?? 'Tour en attente';
    const turnState = createElement('div', 'battle-turn-state');
    turnState.append(createElement('span', 'battle-round-chip', `Tour ${battle.round}`));
    turnState.append(createElement('span', 'battle-active-label', activeActor));
    let player;
    if (battle.lord !== null) {
      player = createElement('div', 'battle-player-summary');
      player.append(renderBattleLord(battle.lord, dungeon, battle.activeActorId), renderPlayerResources(dungeon));
      player.append(createElement('strong', undefined, battle.lord.name));
    }
    header.append(identity, turnState);
    panel.append(header);

    const order = createElement('div', 'battle-turn-order');
    order.append(createElement('span', 'battle-order-label', 'Tour ' + battle.round + ' · Initiative'));
    for (const actorId of battle.turnOrder) {
      const isActive = actorId === battle.activeActorId;
      if (battle.lord !== null && actorId === battle.lord.id) {
        const chip = createElement(
          'span',
          `battle-order-chip battle-order-dungeon${isActive ? ' battle-order-active' : ''}`,
          `${battle.lord.name}${isActive ? ' · actif' : ''}`,
        );
        if (isActive) {
          chip.setAttribute('aria-current', 'step');
        }
        order.append(chip);
        continue;
      }
      const actor = battle.actors.find((item) => item.id === actorId);
      if (actor === undefined || actor.hp <= 0) {
        continue;
      }
      const chip = createElement(
        'span',
        `battle-order-chip battle-order-${actor.side}${isActive ? ' battle-order-active' : ''}`,
        `${actor.name} · ${actor.initiative}${isActive ? ' · actif' : ''}`,
      );
      if (isActive) {
        chip.setAttribute('aria-current', 'step');
      }
      order.append(chip);
    }
    panel.append(order);

    const formation = createElement('div', 'battle-arena');
    const defenders = createElement('section', 'battle-side battle-side-dungeon');
    defenders.append(createElement(
      'h4',
      'battle-side-title',
      hero?.name ?? battle.lord?.name ?? 'Defenders',
    ));
    const partyMembers = createElement('div', 'battle-party-members');
    const slaveIds = new Set(slaves.map((slave) => slave.id));
    const monsters = battle.actors.filter(
      (actor) => actor.side === 'dungeon' && actor.kind === 'monster',
    );
    for (const actor of monsters) {
      partyMembers.append(renderBattleActor(actor, battle.activeActorId));
    }
    if (player) partyMembers.append(player);
    const battleSlaves = battle.actors.filter(
      (actor) => actor.side === 'dungeon' && slaveIds.has(actor.id),
    );
    for (const actor of battleSlaves) {
      partyMembers.append(renderBattleActor(actor, battle.activeActorId, 'Esclave'));
    }
    const otherAllies = battle.actors.filter(
      (actor) => actor.side === 'dungeon' && actor.kind !== 'monster' &&
        actor.id !== battle.lord?.id && !slaveIds.has(actor.id),
    );
    for (const actor of otherAllies) {
      partyMembers.append(renderBattleActor(actor, battle.activeActorId));
    }
    defenders.append(partyMembers);

    const raiders = createElement('section', 'battle-side battle-side-invader');
    raiders.append(createElement('h4', 'battle-side-title', 'Raiders'));
    const invaders = createElement('div', 'battle-party-members');
    for (const actor of battle.actors.filter((item) => item.side === 'invader')) {
      invaders.append(renderBattleActor(actor, battle.activeActorId, lustStage));
    }
    raiders.append(invaders);
    const round = createElement('div', 'arena-round');
    round.append(createElement('small', undefined, 'MANCHE'), createElement('strong', undefined, String(battle.round)),
      createElement('span', undefined, activeActor));
    const clash = createElement('span', 'battle-arena-divider', 'VS');
    formation.append(defenders, clash, round, raiders);
    panel.append(formation);
    if (battle.violation !== null && battle.violation.text !== '') {
      const beat = createElement('figure', 'battle-violation');
      if (battle.violation.image) {
        const image = createElement('img', 'lust-scene-art');
        image.src = battle.violation.image;
        image.alt = '';
        beat.append(image);
      }
      beat.append(createElement('figcaption', undefined, battle.violation.text));
      journal.querySelector('summary').after(beat);
    }
    if (battle.outcome !== null) {
      panel.append(createElement('p', 'battle-outcome', battleOutcomeLabel(battle.outcome)));
    }
    const controls = createElement('div', 'encounter-controls monster-combat-controls');
    const info = createElement('section', 'unit-info');
    function inspect(id) {
      const actor = battle.actors.find(unit => unit.id === id);
      info.replaceChildren(createElement('h4', 'sheet-title', actor?.name ?? hero?.name ?? battle.lord?.name ?? 'Unit'));
      if (actor) {
        info.append(createElement('p', undefined, actor.combatStyle), renderStatGrid([
          { label: 'HP', value: actor.hp, max: actor.maxHp }, { label: 'Attack', value: actor.attack },
          ...(actor.kind === 'raider' ? [{ label: 'Mana', value: actor.mana, max: actor.maxMana },
            { label: 'Lust', value: actor.lust, max: actor.maxLust }] : []),
        ]));
      } else if (hero) {
        info.append(createElement('p', undefined, hero.classTitle),
          renderPlayerResources(dungeon));
      }
      for (const card of panel.querySelectorAll('[data-actor-id]')) {
        card.setAttribute('aria-pressed', String(card.dataset.actorId === id));
      }
    }
    for (const card of panel.querySelectorAll('[data-actor-id]')) {
      card.tabIndex = 0;
      card.setAttribute('role', 'button');
      card.addEventListener('click', () => inspect(card.dataset.actorId));
      card.addEventListener('keydown', event => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          inspect(card.dataset.actorId);
        }
      });
    }
    inspect(battle.activeActorId ?? battle.actors[0]?.id);
    info.classList.add('battle-inspector');
    controls.append(info);
    if (battle.outcome === null) controls.append(renderBattleActions(battle.actions, createDungeonAction, battle.actors));
    journal.classList.add('battle-journal-compact');
    journal.open = true;
    controls.append(journal);
    panel.append(controls);
    return panel;
  }

  return { renderBattle };
}
