import { renderStatGrid } from './stat-grid.js';
import { renderBattleActor, renderBattleLord } from './battle-unit.js';
import { renderBattleActions } from './battle-actions.js';

export function createCombatRenderer({ createElement, createDungeonAction }) {
  function battleOutcomeLabel(outcome) {
    if (outcome.type === 'room-cleared') {
      return 'The room is cleared: the raider pushes deeper into your dungeon.';
    }
    if (outcome.type === 'raider-down') {
      return 'The raider is down: capture her, enslave her, or resurrect her as a dungeon ally.';
    }
    if (outcome.type === 'raider-captured') {
      return 'The raider reached full LUST: she can be captured and led through LUST scenes.';
    }
    return 'The battle drags on: the raider withdraws from your dungeon.';
  }

  function renderBattle(battle, hero, slaves, journal, lustStage) {
    const panel = createElement('div', 'battle-panel');
    const header = createElement('header', 'battle-hub-header');
    const identity = createElement('div');
    identity.append(createElement('p', 'eyebrow', 'Tactical Encounter'));
    identity.append(createElement('h3', 'battle-title', battle.roomTitle || 'Dungeon Battle'));
    const activeActor = battle.activeActorId === battle.lord?.id
      ? battle.playerActionUsed
        ? 'Action used'
        : 'Your turn'
      : battle.actors.find((actor) => actor.id === battle.activeActorId)?.name ?? 'Awaiting turn';
    const turnState = createElement('div', 'battle-turn-state');
    turnState.append(createElement('span', 'battle-round-chip', `Round ${battle.round}`));
    turnState.append(createElement('span', 'battle-active-label', activeActor));
    header.append(identity, turnState);
    panel.append(header);

    const order = createElement('div', 'battle-turn-order');
    order.append(createElement('span', 'battle-order-label', 'Initiative'));
    for (const actorId of battle.turnOrder) {
      const isActive = actorId === battle.activeActorId;
      if (battle.lord !== null && actorId === battle.lord.id) {
        const chip = createElement(
          'span',
          `battle-order-chip battle-order-dungeon${isActive ? ' battle-order-active' : ''}`,
          `${battle.lord.name}${isActive ? ' · active' : ''}`,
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
        `${actor.name} · ${actor.initiative}${isActive ? ' · active' : ''}`,
      );
      if (isActive) {
        chip.setAttribute('aria-current', 'step');
      }
      order.append(chip);
    }
    panel.append(order);

    const formation = createElement('div', 'battle-actors');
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
    if (battle.lord !== null) {
      partyMembers.append(renderBattleLord(battle.lord, hero, battle.activeActorId));
    }
    const battleSlaves = battle.actors.filter(
      (actor) => actor.side === 'dungeon' && slaveIds.has(actor.id),
    );
    for (const actor of battleSlaves) {
      partyMembers.append(renderBattleActor(actor, battle.activeActorId, 'Slave'));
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
    raiders.append(createElement('h4', 'battle-side-title', 'Raider Party'));
    for (const actor of battle.actors.filter((item) => item.side === 'invader')) {
      raiders.append(renderBattleActor(actor, battle.activeActorId, lustStage));
    }
    const round = createElement('div', 'arena-round');
    round.append(createElement('small', undefined, 'Round'), createElement('strong', undefined, String(battle.round)),
      createElement('span', undefined, activeActor));
    formation.append(defenders, round, raiders);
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
    const controls = createElement('div', 'encounter-controls');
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
          renderStatGrid(hero.stats.map(({ label, value }) => ({ label, value }))));
      }
      for (const card of formation.querySelectorAll('[data-actor-id]')) {
        card.setAttribute('aria-pressed', String(card.dataset.actorId === id));
      }
    }
    for (const card of formation.querySelectorAll('[data-actor-id]')) {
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
    controls.append(info);
    if (battle.outcome === null) controls.append(renderBattleActions(battle.actions, createDungeonAction));
    controls.append(journal);
    panel.append(controls);
    return panel;
  }

  return { renderBattle };
}
