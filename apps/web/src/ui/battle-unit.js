import { createElement, createArtwork } from './dom.js';
import { playerPortraitUrl } from './player-summary.js';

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
    if (actor.side === 'invader') artwork.loading = 'eager';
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
        `${status.id} · ${status.remainingLordTurns === undefined ? status.remainingTicks+' ticks' : status.remainingLordTurns+' tours du héros'}`,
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

export function renderBattleActor(actor, activeActorId, roleLabel) {
  return actor.kind === 'raider'
    ? renderBattleActorCard(actor, activeActorId, 'right', roleLabel ? 'Raider · ' + roleLabel : 'Raider')
    : renderBattleActorCard(actor, activeActorId, 'left', roleLabel);
}

export function renderBattleLord(lord, dungeon, activeActorId) {
  const hero = dungeon.hero;
  const active = lord.id === activeActorId;
  const card = createElement(
    'button',
    'battle-lord-card',
  );
  let portrait;
  const portraitUrl = playerPortraitUrl(hero);
  if (portraitUrl !== null && portraitUrl !== undefined) {
    portrait = createElement('img', 'player-avatar');
    portrait.src = portraitUrl;
    portrait.alt = `${hero.name} portrait`;
    portrait.loading = 'lazy';
    portrait.decoding = 'async';
  } else {
    portrait = createElement('span', 'player-avatar', 'DL');
  }
  card.type = 'button';
  card.title = hero?.name ?? lord.name;
  card.setAttribute('aria-label', card.title);
  if (active) card.setAttribute('aria-current', 'step');
  card.append(portrait);
  card.dataset.actorId = lord.id;
  return card;
}
