import { createDefeatedRaiderList } from '../ui/defeated-raiders.js';
import { renderRaidJournal } from '../ui/raid-journal.js';
import { renderStatGrid } from '../ui/stat-grid.js';
import { createElement, createArtwork, createHeading, createOccupantIcon, renderChips } from '../ui/dom.js';

export function createRaidView({ renderBattle }) {
  function currentRaidScene(raid) {
    for (let index = raid.events.length - 1; index >= 0; index -= 1) {
      const event = raid.events[index];
      if (event.type !== 'SCENE_START' || event.tick !== raid.steps) {
        continue;
      }
      if (typeof event.payload === 'object' && event.payload !== null && !Array.isArray(event.payload)) {
        return event.payload;
      }
    }
    return null;
  }

  function renderRaidScene(scene, raiderImage) {
    const image = typeof scene.image === 'string'
      ? scene.image.startsWith('/')
        ? scene.image
        : `/images/scenes/${scene.image}.webp`
      : raiderImage;
    const title = typeof scene.title === 'string' ? scene.title : 'Raid Scene';
    const description = typeof scene.description === 'string'
      ? scene.description
      : 'A scene interrupts the raider’s advance.';
    const card = createElement('article', 'raid-scene-card');
    card.append(createArtwork(image, title, 'raid-scene-image', raiderImage));
    const copy = createElement('div', 'raid-scene-copy');
    copy.append(createElement('h3', undefined, title));
    copy.append(createElement('p', undefined, description));
    card.append(copy);
    return card;
  }

  function renderRaiderSheet(raider) {
    const sheet = raider.sheet;
    if (!sheet) {
      return createElement('div', 'raider-sheet');
    }
    const section = createElement('details', 'raider-sheet');
    section.append(createElement(
      'summary',
      undefined,
      `Character Sheet · ${sheet.archetype ?? 'Unknown Archetype'} · Level ${sheet.level}`,
    ));
    const body = createElement('div', 'raider-sheet-body');
    body.append(renderStatGrid(Object.entries(sheet.stats).map(([label, value]) => ({ label, value }))));
    const traits = createElement('div', 'slave-sheet-row');
    traits.append(createElement('span', 'slave-sheet-label', 'Traits'));
    traits.append(renderChips(sheet.physicalTraits, 'tag-list'));
    body.append(traits);
    const kinks = createElement('div', 'slave-sheet-row');
    kinks.append(createElement('span', 'slave-sheet-label', 'Kinks'));
    kinks.append(renderChips(sheet.kinks, 'tag-list'));
    body.append(kinks);
    const turnOffs = createElement('div', 'slave-sheet-row');
    turnOffs.append(createElement('span', 'slave-sheet-label', 'Turn-offs'));
    turnOffs.append(renderChips(sheet.turnOffs, 'tag-list tag-list-off'));
    body.append(turnOffs);
    const skills = createElement('div', 'slave-sheet-row');
    skills.append(createElement('span', 'slave-sheet-label', 'Skills'));
    const skillList = createElement('div', 'tag-list');
    for (const skill of sheet.skills) {
      const chip = createElement('span', 'tag-chip', `${skill.title} · Rank ${skill.rank}/${skill.maxRank}`);
      chip.title = skill.effectSummary;
      skillList.append(chip);
    }
    if (sheet.skills.length === 0) {
      skillList.append(createElement('span', 'tag-chip tag-chip-empty', 'None'));
    }
    skills.append(skillList);
    body.append(skills);
    section.append(body);
    return section;
  }

  function renderRaid(dungeon, slaves) {
    const { raid, event } = dungeon;
    const section = createElement('section', 'game-section raid-screen');
    const atEntrance = raid.currentRoom === null && raid.steps === 0;
    const scene = currentRaidScene(raid);
    if (raid.battle && raid.blockedReason === null) {
      const field = createElement('article', 'raid-battle-card raid-tactical-card');
      field.append(renderBattle(raid.battle, dungeon, slaves, renderRaidJournal(raid.events, true), raid.currentRaider.lustStage));
      section.append(field);
      return section;
    }
    if (atEntrance) {
      section.classList.add('raid-at-entrance');
    }
    section.append(createHeading(
      atEntrance && raid.raiderNumber === 1 ? 'Dungeon Entrance' : `Night Raid · Day ${raid.day}`,
      `Raider ${raid.raiderNumber} of ${raid.raiderCount}`,
    ));
    const progress = createElement('div', 'raid-progress');
    progress.append(createElement(
      'p',
      'raid-progress-label',
      raid.complete ? 'Raid complete' : `Invasion progress · Raider ${raid.raiderNumber} / ${raid.raiderCount}`,
    ));
    const progressBar = createElement('progress');
    progressBar.max = raid.raiderCount;
    progressBar.value = raid.complete ? raid.raiderCount : raid.raiderNumber;
    progressBar.setAttribute(
      'aria-label',
      raid.complete
        ? `Raid complete · ${raid.raiderCount} raiders`
        : `Raider ${raid.raiderNumber} of ${raid.raiderCount}`,
    );
    progress.append(progressBar);
    section.append(progress);
    if (event !== undefined && event.id !== 'none') {
      const eventCard = createElement('article', 'raid-event-card');
      eventCard.append(createElement('h3', undefined, 'Night Modifier'));
      eventCard.append(createElement('p', undefined, event.description));
      section.append(eventCard);
    }
    if (scene !== null) {
      section.append(renderRaidScene(scene, raid.currentRaider.image));
    }

    const battle = createElement(
      'article',
      `raid-battle-card${raid.battle !== null ? ' raid-tactical-card' : ''}`,
    );
    if (raid.battle === null) {
      const raiderPortrait = createArtwork(
        raid.currentRaider.image,
        raid.currentRaider.name,
        'raider-portrait',
        '/images/descendant/mission/raider.webp',
      );
      const raiderTitle = raid.currentRaider.name.replace(/\s+\d+$/, '');
      const identity = createElement('div', 'raid-identity');
      const traits = createElement(
        'p',
        'raider-traits',
        `Level ${raid.currentRaider.level} · ${raid.currentRaider.lustStage} · Attack: ${raid.currentRaider.damage} · Traits: ${raid.currentRaider.traits.join(', ')} · Resistances: damage ${raid.currentRaider.resistances.damage}%, lust ${raid.currentRaider.resistances.lust}%, control ${raid.currentRaider.resistances.control}%`,
      );
      if (atEntrance) {
        identity.classList.add('raid-arrival-identity');
        const copy = createElement('div', 'raid-arrival-copy');
        copy.append(createElement('h3', undefined, raid.currentRaider.name));
        copy.append(createElement(
          'p',
          undefined,
          `The ${raiderTitle} can't wait to find some gold and treasure.`,
        ));
        copy.append(traits);
        identity.append(raiderPortrait, copy);
      } else {
        identity.append(raiderPortrait, createElement('h3', undefined, raid.currentRaider.name), traits);
      }
      battle.append(identity, renderRaiderSheet(raid.currentRaider));
      if (!atEntrance && !raid.complete) {
        battle.append(createElement(
          'p',
          'combat-round-label',
          `Round ${raid.round} · ${raid.playerActionUsed ? 'Bonus action used' : 'Bonus action available'}`,
        ));
      }
      for (const [label, value, max, kind] of [
        ['Health', raid.raiderHp, raid.maxRaiderHp, 'health'],
        ['Lust', raid.raiderLust, raid.maxRaiderLust, 'lust'],
        ['Mana', raid.raiderMana, raid.maxRaiderMana, 'mana'],
      ]) {
        const meter = createElement('div', `raid-meter raid-meter-${kind}`);
        const details = createElement(
          'div',
          'raid-meter-label',
          `${label}: ${Math.max(0, Math.ceil(value))} / ${Math.ceil(max)}`,
        );
        const progress = createElement('progress');
        progress.max = max;
        progress.value = value;
        progress.setAttribute('aria-label', `${label} ${value} of ${max}`);
        meter.append(details, progress);
        battle.append(meter);
      }
      if (raid.raiderStatuses.length > 0) {
        const statuses = createElement('div', 'raid-statuses');
        for (const effect of raid.raiderStatuses) {
          statuses.append(createElement(
            'span',
            'raid-status',
            `${effect.id} · ${effect.remainingTicks} ticks`,
          ));
        }
        battle.append(statuses);
      }
      if (raid.trapEncounter !== null) {
        battle.append(createElement(
          'p',
          'raid-trap-encounter',
          'Trap encounter: the trap applies its effect against the raider. You have one action this turn before she slips into the corridors.',
        ));
      }
    }
    if (raid.currentRoom !== null && raid.battle === null) {
      battle.append(createElement(
        'h3',
        undefined,
        `${raid.currentRoom.title}${raid.round > 0 ? ` · Round ${raid.round}` : ''}`,
      ));
      const occupants = createElement('div', 'room-occupants');
      for (const occupant of raid.currentRoom.occupants) {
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
              : undefined;
          item.append(createArtwork(occupant.image, occupant.label, 'occupant-art', fallback));
        }
        const details = createElement('div', 'occupant-details');
        details.append(createElement('span', 'occupant-name', occupant.label));
        if (occupant.kind === 'monster') {
          details.append(createElement(
            'span',
            'occupant-progress',
            `HP ${occupant.hp ?? '—'} · ATK ${occupant.attack ?? '—'} · ${occupant.combatStyle ?? 'physical'} style`,
          ));
        }
        if (occupant.level !== undefined) {
          details.append(createElement(
            'span',
            'occupant-progress',
            occupant.kind === 'trap' ? `Rank ${occupant.level}` : `Level ${occupant.level}`,
          ));
        }
        if (occupant.armed !== undefined) {
          details.append(createElement('span', 'occupant-progress', occupant.armed ? 'Armed' : 'Disarmed'));
        }
        item.append(details);
        occupants.append(item);
      }
      if (occupants.childElementCount === 0) {
        occupants.append(createElement('div', 'occupant', 'Unoccupied'));
      }
      battle.append(occupants);
    } else if (
      raid.battle === null &&
      raid.currentRoom === null &&
      !raid.complete &&
      !atEntrance
    ) {
      battle.append(createElement('p', 'raid-paused', 'The raider is moving between rooms.'));
    }
    if (raid.demonAlly !== null && raid.battle === null) {
      battle.append(createElement(
        'p',
        'room-meta',
        `${raid.demonAlly.name} · HP ${raid.demonAlly.hp}/${raid.demonAlly.maxHp} · ATK ${raid.demonAlly.attack}`,
      ));
    }
    if (raid.blockedReason !== null && scene === null) {
      battle.append(createElement('p', 'raid-paused', raid.blockedReason));
    }
    if (raid.complete && raid.report !== null) {
      battle.append(createElement(
        'p',
        'raid-report',
        `Raid complete: ${raid.report.defeated} defeated, ${raid.report.captured} captured, ${raid.report.goldStolen} Gold stolen.`,
      ));
    }
    section.append(battle);

    const defeatDiary = createElement('article', 'raid-defeat-diary info-card');
    defeatDiary.append(createElement('h3', undefined, 'Raid Event · Defeated Raiders'));
    defeatDiary.append(createDefeatedRaiderList(raid.defeatedRaiders));
    section.append(defeatDiary);

    if (raid.battle === null) section.append(renderRaidJournal(raid.events, false));
    return section;
  }

  return { renderRaid };
}
