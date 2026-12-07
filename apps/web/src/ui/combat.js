export function createCombatRenderer({ createElement, createArtwork, createDungeonAction }) {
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

  function renderBattleActorCard(actor, activeActorId, imagePosition, roleLabel) {
    const active = actor.id === activeActorId;
    const card = createElement(
      'div',
      `battle-actor battle-actor-${actor.side}${actor.kind === 'raider' ? ' battle-actor-raider' : ''}${actor.hp <= 0 ? ' battle-actor-down' : ''}${active ? ' battle-actor-active' : ''}`,
    );
    card.dataset.actorId = actor.id;
    let artwork;
    if (actor.image !== null) {
      artwork = createArtwork(
        actor.image,
        actor.name,
        'battle-actor-art',
        actor.side === 'invader'
          ? '/images/descendant/mission/raider.webp'
          : '/images/icons/creature_icon.webp',
      );
    } else {
      artwork = createElement(
        'span',
        'battle-actor-art battle-unit-seal',
        actor.name.charAt(0).toUpperCase(),
      );
    }
    const details = createElement('div', 'battle-actor-details');
    details.append(createElement('span', 'battle-actor-name', actor.name));
    details.append(createElement(
      'span',
      'battle-actor-role',
      roleLabel ?? (actor.kind === 'raider' ? 'Raider' : actor.kind === 'monster' ? 'Monster' : 'Ally'),
    ));
    details.append(createElement(
      'span',
      'battle-actor-meta',
      `${actor.combatStyle} · ATK ${actor.attack}`,
    ));
    for (const [label, value, max, kind] of [
      ['HP', actor.hp, actor.maxHp, 'health'],
      ...(actor.kind === 'raider' ? [['Mana', actor.mana, actor.maxMana, 'mana']] : []),
      ...(actor.kind === 'raider' ? [['Lust', actor.lust, actor.maxLust, 'lust']] : []),
    ]) {
      const meter = createElement('div', `raid-meter raid-meter-${kind}`);
      meter.append(createElement(
        'div',
        'raid-meter-label',
        `${label}: ${Math.max(0, Math.ceil(value))} / ${Math.ceil(max)}`,
      ));
      const progress = createElement('progress');
      progress.max = max;
      progress.value = value;
      progress.setAttribute('aria-label', `${label} ${value} of ${max}`);
      meter.append(progress);
      details.append(meter);
    }
    if (actor.kind === 'raider') {
      details.append(createElement(
        'span',
        'battle-actor-resistances',
        `RES · DMG ${actor.resistances.damage}% · LUST ${actor.resistances.lust}% · CTRL ${actor.resistances.control}%`,
      ));
    }
    if (actor.statuses.length > 0) {
      const statuses = createElement('div', 'raid-statuses');
      for (const status of actor.statuses) {
        statuses.append(createElement(
          'span',
          'raid-status',
          `${status.id} · ${status.remainingTicks} ticks`,
        ));
      }
      details.append(statuses);
    }
    if (imagePosition === 'right') {
      card.append(details, artwork);
    } else {
      card.append(artwork, details);
    }
    return card;
  }

  function renderBattleActor(actor, activeActorId, roleLabel) {
    return actor.kind === 'raider'
      ? renderRaiderCard(actor, activeActorId)
      : renderBattleActorCard(actor, activeActorId, 'left', roleLabel);
  }

  function renderRaiderCard(raider, activeActorId) {
    return renderBattleActorCard(raider, activeActorId, 'right');
  }

  function renderBattleLord(lord, hero, activeActorId) {
    const active = lord.id === activeActorId;
    const card = createElement(
      'div',
      `battle-actor battle-actor-dungeon battle-lord-card${active ? ' battle-actor-active' : ''}`,
    );
    let portrait;
    const portraitUrl = hero?.portrait?.url;
    if (portraitUrl !== null && portraitUrl !== undefined) {
      portrait = createElement('img', 'battle-actor-art');
      portrait.src = portraitUrl;
      portrait.alt = `${hero.name} portrait`;
      portrait.loading = 'lazy';
      portrait.decoding = 'async';
    } else {
      portrait = createElement('span', 'battle-lord-seal', 'DL');
    }
    const details = createElement('div', 'battle-actor-details');
    details.append(createElement('span', 'battle-actor-name', hero?.name ?? lord.name));
    details.append(createElement('span', 'battle-actor-role', 'You · Dungeon Lord'));
    if (hero?.classTitle !== undefined) {
      details.append(createElement('span', 'battle-actor-meta', hero.classTitle));
    }
    card.append(portrait, details);
    card.dataset.actorId = lord.id;
    return card;
  }

  function renderBattleActions(actions) {
    const panel = createElement('section', 'battle-action-dock');
    panel.setAttribute('aria-label', 'Battle actions');
    const categories = [
      {
        id: 'skills',
        title: 'Attack / Skills',
        actions: actions.filter((action) => action.id === 'shadow-strike'),
      },
      {
        id: 'spells',
        title: 'Cast a Spell',
        actions: actions.filter((action) => action.id === 'cast-spell'),
      },
      {
        id: 'items',
        title: 'Use an Item',
        actions: [],
      },
      {
        id: 'command',
        title: 'Command',
        actions: actions.filter((action) => action.id === 'battle-command'),
      },
    ];
    const actionGrid = createElement('div', 'battle-action-grid');
    for (const category of categories) {
      const group = createElement('section', `battle-action-category battle-action-${category.id}`);
      group.append(createElement('h4', 'battle-action-category-title', category.title));
      if (category.actions.length > 0) {
        for (const action of category.actions) {
          const actionRow = createElement('div', 'battle-action-with-icon');
          const icon = createElement('img', 'battle-action-icon');
          icon.src = category.id === 'skills'
            ? '/images/icons/strength_icon.webp'
            : '/images/icons/spell_icon.webp';
          icon.alt = '';
          icon.setAttribute('aria-hidden', 'true');
          actionRow.append(icon, createDungeonAction(action));
          group.append(actionRow);
        }
      } else if (category.id === 'items') {
        const itemButton = createElement('button', 'battle-item-unavailable', 'Use an Item');
        itemButton.type = 'button';
        itemButton.disabled = true;
        itemButton.title = 'No item action is exposed by the current combat data.';
        group.append(itemButton, createElement(
          'p',
          'battle-action-empty',
          'Items are not exposed by the current combat actions.',
        ));
      } else {
        group.append(createElement(
          'p',
          'battle-action-empty',
          `No ${category.title.toLowerCase()} actions are available in this encounter.`,
        ));
      }
      actionGrid.append(group);
    }
    panel.append(actionGrid);
    const endTurn = actions.find((action) => action.id === 'end-battle-turn');
    if (endTurn !== undefined) {
      const control = createDungeonAction(endTurn);
      control.classList.add('battle-end-turn');
      panel.append(control);
    }
    return panel;
  }

  function renderBattle(battle, hero, slaves) {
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
      raiders.append(renderBattleActor(actor, battle.activeActorId));
    }
    formation.append(defenders, raiders);
    panel.append(formation);
    if (battle.violation !== null && battle.violation.text !== '') {
      panel.append(createElement('p', 'battle-violation', battle.violation.text));
    }
    if (battle.outcome !== null) {
      panel.append(createElement('p', 'battle-outcome', battleOutcomeLabel(battle.outcome)));
    }
    if (battle.outcome === null) {
      panel.append(renderBattleActions(battle.actions));
    }
    return panel;
  }

  return { renderBattle };
}
