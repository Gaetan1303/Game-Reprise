import { renderStatGrid } from '../ui/stat-grid.js';
import { createElement, createArtwork, createHeading, createMedia, createOccupantIcon } from '../ui/dom.js';

export function createRoomsView({ createRoomAction, roomDialog, roomDetail }) {
  function createRoomCard(room, detailed = false, skipActions = false) {
    const card = createElement('article', 'room-card');
    card.dataset.roomId = room.id;
    card.append(createElement('h3', undefined, room.title));

    const occupants = createElement('div', 'room-occupants');
    for (const occupant of room.occupants ?? (room.occupant === null ? [] : [room.occupant])) {
      const item = createElement(
        'div',
        `occupant${occupant.image === undefined ? '' : ' occupant-with-art'}`,
      );
      item.append(createOccupantIcon(occupant));
      if (occupant.image !== undefined) {
        const fallback = occupant.kind === 'trap'
          ? '/images/icons/trap_icon.webp'
          : occupant.kind === 'monster'
            ? '/images/icons/creature_icon.webp'
            : '/images/icons/captured_icon.webp';
        item.append(createArtwork(occupant.image, occupant.label, 'occupant-art', fallback));
      }
      const details = createElement('div', 'occupant-details');
      details.append(createElement('span', 'occupant-name', occupant.label));
      if (occupant.level !== undefined) {
        details.append(createElement(
          'span',
          'occupant-progress',
          occupant.kind === 'trap'
            ? `Rank ${occupant.level}`
            : `Level ${occupant.level} · ${occupant.experience ?? 0}/${occupant.experienceToNextLevel ?? 100} XP`,
        ));
      }
      if (occupant.kind === 'slave' && occupant.hp !== undefined) {
        details.append(createElement('span', 'occupant-progress', `PV · ${occupant.hp}/${occupant.maxHp}`));
      }
      if (occupant.evolution !== undefined) {
        details.append(createElement('span', 'occupant-evolution', occupant.evolution));
      }
      if (occupant.kind === 'monster' && occupant.hp !== undefined && occupant.attack !== undefined) {
        const style = typeof occupant.combatStyle === 'string'
          ? occupant.combatStyle.charAt(0).toUpperCase() + occupant.combatStyle.slice(1)
          : null;
        const stats = [{ label: 'HP', value: occupant.hp }, { label: 'Attack', value: occupant.attack }];
        if (occupant.lustAttack > 0) stats.push({ label: 'Lust', value: occupant.lustAttack });
        if (style) details.append(createElement('span', 'occupant-progress', style));
        details.append(renderStatGrid(stats));
      }
      if (occupant.kind === 'trap' && occupant.effect !== undefined && occupant.magnitude !== undefined) {
        const effect = occupant.effect === 'damage'
          ? `Damage ${occupant.magnitude}`
          : occupant.effect === 'lust'
            ? `Lust ${occupant.magnitude}`
            : occupant.effect === 'slow'
              ? `Slow ${occupant.magnitude}%`
              : `Stun ${occupant.magnitude}`;
        const state = occupant.armed === false ? ' · Désarmé' : '';
        details.append(createElement('span', 'occupant-progress', effect + state));
      }
      if (occupant.evolutions?.length > 0) {
        details.append(createElement(
          'span',
          'occupant-evolutions',
          `Evolutions: ${occupant.evolutions.join(', ')}`,
        ));
      }
      if (occupant.armed !== undefined) {
        details.append(createElement('span', 'occupant-progress', occupant.armed ? 'Armé' : 'Désarmé'));
      }
      item.append(details);
      occupants.append(item);
    }
    if (occupants.childElementCount === 0) {
      occupants.append(createElement('div', 'occupant', 'Inoccupé'));
    }
    card.append(occupants, createMedia(room.media));

    if (room.built === false) {
      card.append(createElement('p', 'room-meta', `Coût de construction : ${room.cost} or`));
    } else if (room.tier !== undefined) {
      card.append(createElement('p', 'room-meta', `Tier ${room.tier}`));
    }

    if (!skipActions) {
      const actions = createElement('div', 'room-actions');
      for (const action of room.actions) {
        if (detailed && action.id === 'open-room') {
          continue;
        }
        actions.append(createRoomAction(action, room.id));
      }
      card.append(actions);
    }
    return card;
  }

  function showRoomDialog(room) {
    roomDetail.replaceChildren(createRoomCard(room, true));
    if (!roomDialog.open) {
      roomDialog.showModal();
    }
  }

  function renderRoomGrid(rooms, heading, subtitle) {
    const section = createElement('section', 'game-section');
    section.append(createHeading(heading, subtitle));
    const grid = createElement('div', 'room-grid');
    grid.append(...rooms.map((room) => createRoomCard(room)));
    section.append(grid);
    return section;
  }

  return { createRoomCard, showRoomDialog, renderRoomGrid };
}
