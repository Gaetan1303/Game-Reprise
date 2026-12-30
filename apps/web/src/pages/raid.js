import { createDefeatedRaiderList } from '../ui/defeated-raiders.js';
import { renderRaidJournal } from '../ui/raid-journal.js';
import { renderStatGrid } from '../ui/stat-grid.js';
import { createElement, createArtwork, createHeading, createOccupantIcon, renderChips } from '../ui/dom.js';
import { renderRaidMeter, renderRaidStatuses } from '../ui/meters.js';
import { createActionPopup } from '../ui/battle-actions.js';
import { renderCommandDock } from '../ui/command-dock.js';

export function createRaidView({ renderBattle, createDungeonAction, saveRaid }) {
  function renderTrapEncounter(dungeon) {
    const raid = dungeon.raid;
    const arsenal = raid.trapArsenal ?? [];
    const phase = raid.trapPhase ?? 'selection';
    const heroName = dungeon.hero?.name || 'Héros';
    const names = { selection: 'Choix du piège', trap: 'Tour du piège', hero: `Intervention de ${heroName}`, result: 'Résultat' };
    const families = { mechanical: 'Mécanique', alchemy: 'Alchimie', monster: 'Monstres', physical: 'Physique', magic: 'Magie', lust: 'LUST' };
    let selected = arsenal.find(item => item.id === raid.selectedTrapId) ?? arsenal.find(item => item.enabled) ?? arsenal[0];
    const section = createElement('section', 'trap-tactical-screen');
    const heading = createElement('header', 'trap-tactical-heading');
    const saveButton = createElement('button', 'trap-filter', 'Sauvegarder');
    saveButton.type = 'button';
    saveButton.addEventListener('click', async () => {
      saveButton.disabled = true;
      try { await saveRaid(); } catch (error) { saveButton.title = error instanceof Error ? error.message : 'Sauvegarde impossible.'; }
      finally { saveButton.disabled = false; }
    });
    heading.append(createElement('span', 'trap-kicker', `${raid.currentRoom?.title ?? 'Salle de pièges'} · Raider ${raid.raiderNumber}/${raid.raiderCount}`),
      createElement('h2', undefined, names[phase]), createElement('span', 'trap-kicker', `Jour ${raid.day}`), saveButton);
    section.append(heading);
    const route = createElement('div', 'trap-route');
    route.append(createElement('span', undefined, 'Entrée ✓'),
      createElement('span', 'is-active', `Salle ${raid.roomNumber ?? 1}/${raid.roomCount ?? 1}`),
      createElement('span', undefined, 'Couloir'), createElement('span', undefined, 'Cœur'));
    const steps = createElement('div', 'trap-steps');
    const currentStep = ['selection', 'trap', 'hero', 'result'].indexOf(phase);
    for (const [index, label] of ['Sélection', 'Tour du piège', 'Tour du héros', 'Résultat', 'Fin'].entries()) {
      steps.append(createElement('span', index === currentStep ? 'is-active' : '', `${index + 1}. ${label}`));
    }
    section.append(route, steps);
    const arena = createElement('div', 'trap-tactical-arena');
    const left = createElement('article', 'trap-tactical-panel');
    const art = createArtwork(selected?.image ?? '/images/icons/trap_icon.webp', selected?.title ?? 'Piège', 'trap-main-art', '/images/icons/trap_icon.webp');
    const trapName = createElement('h3', undefined, selected?.title ?? 'Aucun piège prêt');
    const trapInfo = createElement('p', 'trap-kicker');
    const updatePreview = () => {
      art.src = selected?.image ?? '/images/icons/trap_icon.webp';
      art.alt = selected?.title ?? 'Piège';
      trapName.textContent = selected?.title ?? 'Aucun piège prêt';
      trapInfo.textContent = selected ? `${families[selected.family] ?? selected.family} · ${selected.effect} ${selected.magnitude} · ${selected.armed ? 'Armé' : selected.disabledReason}` : '';
      primary.replaceChildren();
      const action = phase === 'selection' ? dungeon.actions.find(item => item.id === 'trigger-trap' && item.payload?.trapId === selected?.id)
        : phase === 'trap' ? dungeon.actions.find(item => item.id === 'continue-trap')
        : dungeon.actions.find(item => item.id === 'end-battle-turn');
      if (action) primary.append(createDungeonAction(action));
    };
    left.append(art, trapName, trapInfo);
    const hero = createElement('div', 'trap-hero');
    hero.append(createArtwork(dungeon.hero?.portrait?.url ?? '/images/icons/hero_icon.webp', heroName, 'trap-hero-portrait', '/images/icons/hero_icon.webp'),
      createElement('div', undefined, `${heroName} · ${dungeon.mana} Mana · ${dungeon.energy} Énergie`));
    left.append(hero);
    const center = createElement('article', 'trap-tactical-panel trap-tactical-center');
    center.append(createElement('h3', undefined, names[phase]));
    const explain = phase === 'selection' ? 'Choisissez un piège installé. Le choix ne consomme aucune ressource.'
      : phase === 'trap' ? 'Le piège se déclenche. Ses effets sont appliqués au Raider.'
      : phase === 'hero' ? `Le piège a agi. ${heroName} peut intervenir une fois ou passer.`
      : 'Le tour est terminé. Consultez les effets avant de poursuivre.';
    center.append(createElement('p', undefined, explain));
    if (phase === 'selection') {
      const filters = createElement('div', 'trap-filters');
      const cards = createElement('div', 'trap-arsenal');
      const show = family => {
        cards.replaceChildren();
        for (const trap of arsenal.filter(item => family === 'all' || item.family === family)) {
          const button = createElement('button', `trap-card${selected?.id === trap.id ? ' is-selected' : ''}`);
          button.type = 'button';
          button.append(createArtwork(trap.image, trap.title, 'trap-card-art', '/images/icons/trap_icon.webp'),
            createElement('span', undefined, trap.title), createElement('small', undefined, `${families[trap.family] ?? trap.family} · ${trap.effect} ${trap.magnitude}`));
          if (!trap.enabled) button.append(createElement('small', 'disabled-reason', trap.disabledReason));
          button.addEventListener('click', () => { selected = trap; for (const card of cards.children) card.classList.remove('is-selected'); button.classList.add('is-selected'); updatePreview(); });
          cards.append(button);
        }
      };
      for (const [family, label] of [['all', 'Tous'], ...Object.entries(families)]) {
        const filter = createElement('button', 'trap-filter', label);
        filter.type = 'button';
        filter.addEventListener('click', () => show(family));
        filters.append(filter);
      }
      show('all');
      center.append(filters, cards);
    } else if (phase === 'hero') {
      const powers = renderRaidPowers(dungeon.actions);
      if (powers) center.append(powers);
    } else if (phase === 'trap') {
      center.append(createElement('p', 'trap-kicker', selected?.title));
    } else {
      center.append(createArtwork(raid.currentRaider.image, raid.currentRaider.name, 'trap-result-art', '/images/descendant/mission/raider.webp'));
      const recent = raid.events.filter(item => ['TRAP_TRIGGERED', 'SPELL_CAST', 'SHADOW_STRIKE', 'SIN_CORRECTION'].includes(item.type)).slice(-4);
      for (const item of recent) {
        const payload = item.payload ?? {};
        const text = item.type === 'TRAP_TRIGGERED' ? `Piège : ${payload.effect ?? 'effet'} ${payload.magnitude ?? 0} (résistance ${payload.resistance ?? 0} %)`
          : item.type === 'SIN_CORRECTION' ? `Correction : ${payload.damage ?? 0} dégâts` : item.type === 'SHADOW_STRIKE' ? `Frappe d’ombre : ${payload.damage ?? 0} dégâts`
          : `Sort : ${payload.effect ?? 'effet'} ${payload.damage ?? payload.lust ?? ''}`;
        center.append(createElement('p', 'trap-result-line', text));
      }
    }
    const primary = createElement('div', 'trap-primary');
    center.append(primary);
    const right = createElement('article', 'trap-tactical-panel trap-raider');
    right.append(createArtwork(raid.currentRaider.image, raid.currentRaider.name, 'trap-raider-portrait', '/images/descendant/mission/raider.webp'),
      createElement('h3', undefined, `${raid.currentRaider.name} · Niv. ${raid.currentRaider.level}`));
    for (const [label, value, max, kind] of [['Vitalité', raid.raiderHp, raid.maxRaiderHp, 'health'], ['Luxure', raid.raiderLust, raid.maxRaiderLust, 'lust'], ['Mana', raid.raiderMana, raid.maxRaiderMana, 'mana']]) {
      right.append(renderRaidMeter({ label, value, max, kind }));
    }
    right.append(renderRaidStatuses(raid.raiderStatuses), renderRaiderSheet(raid.currentRaider));
    arena.append(left, center, right);
    section.append(arena);
    const journal = renderRaidJournal(raid.events, true);
    journal.classList.add('trap-journal');
    section.append(journal);
    updatePreview();
    return section;
  }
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
      : 'Une scène interrompt l’avancée du raider.';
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
      `Fiche · ${sheet.archetype ?? 'Archétype inconnu'} · Niveau ${sheet.level}`,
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

  function isRaidPower(action) {
    return ['simple-strike', 'shadow-strike', 'lust-impulse', 'sin-lust-act', 'cast-spell'].includes(action.id);
  }

  function renderRaidPowers(actions) {
    const spells = actions.filter(action => action.id === 'cast-spell');
    const groups = [
      { title: 'Attaques', actions: actions.filter(action => ['simple-strike', 'shadow-strike'].includes(action.id)) },
      { title: 'Magie', actions: spells.filter(action => !['heritage', 'lust'].includes(action.payload?.category)) },
      { title: 'Héritages', actions: spells.filter(action => action.payload?.category === 'heritage') },
      { title: 'LUST', actions: actions.filter(action => action.id === 'lust-impulse' || action.id === 'sin-lust-act' ||
        (action.id === 'cast-spell' && action.payload?.category === 'lust')) },
    ];
    if (!groups.some(group => group.actions.length)) return null;
    return renderCommandDock(groups, createDungeonAction, [], group =>
      createActionPopup(group.title, group.actions, createDungeonAction, { spellCards: group.title !== 'Attaques' }));
  }

  function renderEntranceCommands(actions) {
    const commands = createElement('section', 'raid-entrance-commands');
    commands.setAttribute('aria-label', 'Préparation du raid');
    const powers = renderRaidPowers(actions);
    for (const action of actions) {
      if (isRaidPower(action)) continue;
      const control = createDungeonAction(action);
      if (action.id === 'advance-raid' || action.id === 'continue-raid') {
        control.classList.add('raid-entry-primary');
        if (action.id === 'advance-raid') {
          control.querySelector('button').textContent = action.label === 'Start Raid' ? 'Lancer le raid' : 'Faire avancer le raider';
        }
      }
      commands.append(control);
    }
    if (powers) commands.append(powers);
    return commands;
  }

  function renderRaid(dungeon, slaves) {
    const { raid, event } = dungeon;
    if (raid.trapEncounter !== null && raid.blockedReason === null) return renderTrapEncounter(dungeon);
    const section = createElement('section', 'game-section raid-screen');
    const atEntrance = raid.currentRoom === null && raid.steps === 0 && !raid.complete;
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
      atEntrance ? 'Entrée du donjon' : 'Raid nocturne',
      `Jour ${raid.day} · Raider ${raid.raiderNumber} sur ${raid.raiderCount}`,
    ));
    const progress = createElement('div', 'raid-progress');
    progress.append(createElement(
      'p',
      'raid-progress-label',
      raid.complete ? 'Raid terminé' : `Invasion · Raider ${raid.raiderNumber} / ${raid.raiderCount}`,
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
      eventCard.append(createElement('h3', undefined, event.title));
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
      const raider = raid.currentRaider;
      const identity = createElement('div', 'raid-identity');
      const traits = createElement(
        'p',
        'raider-traits',
        `Niveau ${raider.level} · ${raider.lustStage} · Attaque ${raider.damage} · ${raider.traits.join(' · ')}`,
      );
      if (atEntrance) {
        identity.classList.add('raid-arrival-identity');
        const copy = createElement('div', 'raid-arrival-copy');
        copy.append(createElement('h3', undefined, raid.currentRaider.name));
        raiderPortrait.loading = 'eager';
        copy.append(traits);
        identity.append(raiderPortrait, copy);
      } else {
        identity.append(raiderPortrait, createElement('h3', undefined, raid.currentRaider.name), traits);
      }
      const stats = atEntrance ? identity.querySelector('.raid-arrival-copy') : battle;
      stats.append(createElement('p', 'raider-traits',
        `Résistances · PV ${raider.resistances.damage} % · LUST ${raider.resistances.lust} % · CTRL ${raider.resistances.control} %`));
      battle.append(identity);
      if (!atEntrance) battle.append(renderRaiderSheet(raider));
      if (!atEntrance && !raid.complete) {
        battle.append(createElement(
          'p',
          'combat-round-label',
          `Tour ${raid.round} · ${raid.playerActionUsed ? 'Action bonus utilisée' : 'Action bonus disponible'}`,
        ));
      }
      for (const [label, value, max, kind] of [
        ['Vitalité', raid.raiderHp, raid.maxRaiderHp, 'health'],
        ['Luxure', raid.raiderLust, raid.maxRaiderLust, 'lust'],
        ['Mana', raid.raiderMana, raid.maxRaiderMana, 'mana'],
      ]) {
        stats.append(renderRaidMeter({ label, value, max, kind }));
      }
      if (raid.raiderStatuses.length > 0) {
        stats.append(renderRaidStatuses(raid.raiderStatuses));
      }
      if (raid.trapEncounter !== null) {
        battle.append(createElement(
          'p',
          'raid-trap-encounter',
          'Rencontre avec un piège : le piège applique son effet au raider. Vous disposez d’une action avant qu’il ne rejoigne les couloirs.',
        ));
      }
    }
    if (raid.currentRoom !== null && raid.battle === null) {
      battle.append(createElement(
        'h3',
        undefined,
        `${raid.currentRoom.title}${raid.round > 0 ? ` · Tour ${raid.round}` : ''}`,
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
            occupant.kind === 'trap' ? `Rang ${occupant.level}` : `Niveau ${occupant.level}`,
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
      battle.append(occupants);
    } else if (
      raid.battle === null &&
      raid.currentRoom === null &&
      !raid.complete &&
      !atEntrance
    ) {
      battle.append(createElement('p', 'raid-paused', 'Le raider se déplace entre les chambres.'));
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
    if (atEntrance) {
      battle.append(renderEntranceCommands(dungeon.actions), renderRaiderSheet(raid.currentRaider));
    }
    section.append(battle);

    const defeatDiary = createElement(atEntrance ? 'details' : 'article', 'raid-defeat-diary info-card');
    defeatDiary.append(createElement(atEntrance ? 'summary' : 'h3', undefined, 'Raiders vaincus'));
    defeatDiary.append(createDefeatedRaiderList(raid.defeatedRaiders, 'Aucun raider vaincu pour le moment.'));
    if (!atEntrance || raid.defeatedRaiders.length) section.append(defeatDiary);

    if (raid.battle === null) section.append(renderRaidJournal(raid.events, false));
    return section;
  }

  return { renderRaid };
}
