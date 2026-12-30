import { createArtwork, createElement, createHeading } from '../ui/dom.js';
import { renderNtrPanel } from './world-pages.js';

const PLACE_STATUS = {
  unknown: 'Inconnu',
  discovered: 'Découvert',
  accessible: 'Accessible',
  locked: 'Verrouillé',
  visited: 'Visité',
  temporary: 'Temporairement inaccessible',
};

function group(title, nodes) {
  const section = createElement('section', 'jrpg-panel');
  section.append(createElement('h3', undefined, title), ...nodes);
  return section;
}

function actionGroupBody(actions, createControl) {
  const row = createElement('div', 'jrpg-actions');
  row.append(...actions.map(createControl));
  return row;
}

function actionGroup(title, actions, createControl) {
  return group(title, [actionGroupBody(actions, createControl)]);
}

/** Action sur place d'un contrat en cours (quartier de la ville, service, lieu de la carte). */
function contractSteps(world, createControl) {
  const steps = world.guild.actions.filter((action) => action.payload?.step === 'survey');
  return steps.length ? [actionGroup('Contrat en cours', steps, createControl)] : [];
}

function recent(world) {
  const list = createElement('ul', 'jrpg-log');
  for (const entry of world.recent.slice(0, 4)) {
    list.append(createElement('li', undefined, `J${entry.day} · ${entry.minute} — ${entry.message}`));
  }
  return world.recent.length ? group('Événements récents', [list]) : null;
}

function drawRoutes(world) {
  const svg = globalThis.document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 100 100');
  svg.setAttribute('preserveAspectRatio', 'none');
  svg.setAttribute('aria-hidden', 'true');
  for (const route of world.routes) {
    const from = world.places.find((place) => place.id === route.from);
    const to = world.places.find((place) => place.id === route.to);
    const line = globalThis.document.createElementNS('http://www.w3.org/2000/svg', 'line');
    for (const [attribute, value] of Object.entries({ x1: from.x, y1: from.y, x2: to.x, y2: to.y })) {
      line.setAttribute(attribute, value);
    }
    svg.append(line);
  }
  return svg;
}

export function createJrpgPages({ createDungeonAction, cityButton, runNpcAction, openDialogue, openNarrative }) {
  function surfaceControl(world, action) {
    return action.id === 'world-open-place' ? createDungeonAction(action) : cityButton(world, action);
  }

  function renderMap(world) {
    const section = createElement('section', 'jrpg-page');
    section.append(createHeading('Carte du monde', `${world.location} · ${world.hour}`));
    const layout = createElement('div', 'jrpg-map-layout');
    const chart = createElement('div', 'jrpg-map');
    chart.setAttribute('aria-label', 'Routes des Marches');
    chart.append(drawRoutes(world));
    const detail = createElement('aside', 'jrpg-panel jrpg-destination');
    detail.setAttribute('aria-live', 'polite');
    const nodes = [];
    function select(place) {
      for (const node of nodes) node.setAttribute('aria-pressed', String(node.dataset.place === place.id));
      detail.replaceChildren(
        createElement('p', 'eyebrow', place.id === world.position ? 'Votre position' : PLACE_STATUS[place.status]),
        createElement('h3', undefined, place.name),
        createElement('p', undefined, place.description),
      );
      if (place.danger) detail.append(createElement('p', 'muted', `Risque de rencontre · ${place.danger} %`));
      if (place.objective) detail.append(createElement('p', undefined, place.objective));
      if (place.image) detail.append(createArtwork(place.image, '', 'jrpg-destination-art'));
      if (place.action) detail.append(surfaceControl(world, place.action));
    }
    for (const place of world.places) {
      const current = place.id === world.position;
      const button = createElement('button', `jrpg-marker is-${place.status}${current ? ' is-current' : ''}`);
      button.type = 'button';
      button.dataset.place = place.id;
      button.style.setProperty('--pin-x', `${place.x}%`);
      button.style.setProperty('--pin-y', `${place.y}%`);
      button.setAttribute('aria-label', `${place.name} · ${current ? 'Vous êtes ici' : PLACE_STATUS[place.status]}`);
      button.title = place.name;
      button.append(createElement('span', 'jrpg-dot'), createElement('span', 'jrpg-pin-label', place.name));
      button.addEventListener('click', () => select(place));
      chart.append(button);
      nodes.push(button);
    }
    select(world.places.find((place) => place.id === world.position));
    layout.append(chart, detail);
    section.append(layout);
    const log = recent(world);
    if (log) section.append(log);
    return section;
  }

  function renderSettlement(world, dungeon) {
    const place = world.places.find((entry) => entry.id === world.position);
    const section = createElement('section', 'jrpg-page jrpg-settlement');
    section.append(createHeading(world.location, `Marches · ${world.hour}`), createElement('p', undefined, place.description));
    const actions = [...world.actions, ...world.guild.actions];
    if (actions.length) section.append(actionGroup('Activités', actions, (action) => surfaceControl(world, action)));
    const localVillagers = dungeon.npcs.npcs.filter((npc) => npc.lastLocation === world.position && npc.npcId.startsWith('villagere-'));
    if (localVillagers.length) section.append(group('Rencontre au village', [renderNtrPanel({ ...dungeon, npcs: { ...dungeon.npcs, npcs: localVillagers } }, { runNpcAction, openDialogue })]));
    const log = recent(world);
    if (log) section.append(log);
    return section;
  }

  function renderCity(town, dungeon, renderCityPanel) {
    const world = dungeon.world;
    const section = createElement('section', 'jrpg-page');
    const art = createElement('header', 'jrpg-city-art');
    art.append(createHeading(world.location, `${world.district} · ${world.hour}`));
    section.append(art);
    const visits = world.actions.filter((action) => action.id === 'city-explore');
    const investigations = world.actions.filter((action) => action.id === 'world-investigate');
    section.append(actionGroup('Visiter la ville', visits, (action) => surfaceControl(world, action)));
    if (investigations.length) section.append(actionGroup('Enquêter', investigations, (action) => surfaceControl(world, action)));
    section.append(...contractSteps(world, (action) => surfaceControl(world, action)));
    const services = createElement('div', 'jrpg-service-grid');
    for (const location of town.locations.filter((entry) => !entry.id.startsWith('unknown-'))) {
      const card = createElement('article', 'jrpg-service');
      card.append(createArtwork(location.image, '', 'jrpg-service-image'),
        createElement('h4', undefined, location.title), createDungeonAction(location.action));
      services.append(card);
    }
    section.append(group('Services', [services]));
    const contacts = dungeon.npcs.npcs.filter((npc) => npc.lastLocation !== 'helliyard');
    if (contacts.length) section.append(group('Rencontres de la ville', [renderNtrPanel({ ...dungeon, npcs: { ...dungeon.npcs, npcs: contacts } }, { runNpcAction, openDialogue })]));
    const localObjectives = world.journal.filter((quest) => !quest.done && ['Contrat', 'Enquête', 'Secondaire'].includes(quest.type));
    if (localObjectives.length) {
      const objectives = createElement('ul', 'jrpg-objectives');
      for (const quest of localObjectives) {
        const next = quest.objectives.find((objective) => !objective.done);
        objectives.append(createElement('li', undefined, next ? `${quest.title} · ${next.text}` : `${quest.title} · ${quest.status}`));
      }
      section.append(group('Objectifs en cours', [objectives]));
    }
    section.append(renderCityPanel(town.city));
    if (world.exitAction) section.append(createDungeonAction(world.exitAction));
    return section;
  }

  function renderService(location, dungeon) {
    const world = dungeon.world;
    const block = createElement('div', 'jrpg-page');
    if (location.id === 'adventurers-guild') {
      const next = world.guild.nextRank ? ` · prochain rang : ${world.guild.nextRank.title} (${world.guild.nextRank.renown} renommée)` : '';
      const rank = createElement('p', undefined, `${world.guild.rank} · ${world.guild.renown} renommée${next}`);
      const actions = world.guild.actions;
      const turnIn = [];
      const { counter, counterReply } = world.guild;
      if (counterReply) turnIn.push(createElement('p', 'jrpg-panel', counterReply));
      if (counter) {
        const report = createElement('article', 'jrpg-panel guild-counter');
        report.append(createElement('h3', undefined, 'Remise au comptoir · ' + counter.title));
        for (const { speaker, text } of counter.lines) {
          report.append(createElement('p', undefined, speaker === 'narration' ? text : speaker + ' — ' + text));
        }
        report.append(actionGroupBody(counter.actions, action => surfaceControl(world, action)));
        turnIn.push(report);
      } else if (world.guild.pendingTurnIn && !world.guild.receptionistAbsent) {
        const talk = createElement('button', 'action-button', 'Parler à la Réceptionniste · remise du rapport');
        talk.type = 'button';
        talk.addEventListener('click', () => openDialogue('receptionist'));
        turnIn.push(talk);
      }
      block.append(group(world.guild.status === 'member' ? 'Tableau des contrats' : 'Inscription', [
        rank,
        ...turnIn,
        ...(actions.length ? [actionGroupBody(actions, (action) => surfaceControl(world, action))] :
          [createElement('p', 'muted', world.journal.some((quest) => quest.type === 'Contrat' && !quest.done)
            ? 'Consultez le Journal pour suivre votre objectif.' : 'Aucun contrat à accepter actuellement.')]),
      ]));
    }
    if (location.id !== 'adventurers-guild') block.append(...contractSteps(world, (action) => surfaceControl(world, action)));
    const rest = world.actions.filter((action) => action.id === 'world-rest');
    if (rest.length) block.append(actionGroup('Repos', rest, (action) => surfaceControl(world, action)));
    const present = dungeon.npcs.npcs.filter(npc => npc.lastLocation === location.id &&
      !(npc.npcId === 'receptionist' && world.guild.receptionistAbsent));
    if (present.length) block.append(group('Interlocuteurs', [
      renderNtrPanel({ ...dungeon, npcs: { ...dungeon.npcs, npcs: present } }, { runNpcAction, openDialogue }),
    ]));
    return block;
  }

  function renderJournal(dungeon) {
    const section = createElement('section', 'jrpg-page');
    section.append(createHeading('Journal', dungeon.world.location));
    const entries = createElement('div', 'jrpg-entry-grid');
    for (const quest of dungeon.world.journal) {
      const objectives = createElement('ul', 'jrpg-objectives');
      for (const objective of quest.objectives) {
        objectives.append(createElement('li', objective.done ? 'is-completed' : '', `${objective.done ? '✓ ' : ''}${objective.text}`));
      }
      entries.append(group(quest.title, [
        createElement('p', 'eyebrow', `${quest.type} · ${quest.status}`),
        objectives,
        ...(quest.giver ? [createElement('p', 'muted', `Commanditaire : ${quest.giver}`)] : []),
        ...(quest.hint ? [createElement('p', 'muted', `Conseil : ${quest.hint}`)] : []),
        ...(quest.reward ? [createElement('p', 'muted', quest.reward)] : []),
      ]));
    }
    section.append(entries);
    const instances = dungeon.narrativeInstances ?? [];
    if (instances.length > 0) {
      const panels = instances.map((instance) => {
        const panel = group(instance.title, [
          createElement('p', 'eyebrow', `${instance.mode} · ${instance.status}`),
          ...(instance.presentation ? [createElement('p', 'muted', instance.presentation)] : []),
        ]);
        if (openNarrative) {
          const open = createElement('button', 'action-button', 'Ouvrir la scène');
          open.type = 'button';
          open.addEventListener('click', () => openNarrative(instance));
          panel.append(open);
        }
        return panel;
      });
      section.append(group('Aventures narratives', panels));
    }
    const known = dungeon.narrativeJournal ?? [];
    if (known.length > 0) {
      const entriesKnown = known.map((entry) => group(entry.title, [
        createElement('p', 'eyebrow', `${entry.status} · ${entry.nodeId}`),
        ...(entry.objective ? [createElement('p', undefined, entry.objective)] : []),
        ...(entry.lastKnownLine ? [createElement('p', 'muted', entry.lastKnownLine)] : []),
      ]));
      section.append(group('Connaissances narratives', entriesKnown));
    }
    const log = recent(dungeon.world);
    if (log) section.append(log);
    return section;
  }

  function renderInventory(dungeon) {
    const section = createElement('section', 'jrpg-page');
    section.append(createHeading('Inventaire', dungeon.hero.name));
    const equipment = (dungeon.hero.equipment ?? []).map((item) => {
      const card = createElement('article', 'jrpg-item');
      card.append(createElement('h4', undefined, item.title), createElement('p', 'muted', item.description));
      if (item.action) card.append(createDungeonAction(item.action));
      return card;
    });
    const stock = dungeon.inventory.stock.map((item) => createElement('li', undefined, `${item.title} × ${item.quantity}`));
    const list = createElement('ul');
    list.append(...stock);
    const grid = createElement('div', 'jrpg-entry-grid');
    const consumables = dungeon.inventory.consumables.map((item) => {
      const card = createElement('div', 'jrpg-item');
      card.append(createElement('h4', undefined, `${item.title} × ${item.quantity}`), createDungeonAction(item.action));
      return card;
    });
    grid.append(group('Consommables', consumables.length ? consumables : [createElement('p', 'muted', 'Aucun consommable en réserve.')]),
      group('Réserves du domaine', [
      createElement('p', undefined, `${dungeon.inventory.materials} / ${dungeon.materialsCap} matériaux`),
      stock.length ? list : createElement('p', 'muted', 'Aucun équipement fabriqué en réserve.'),
    ]), group('Objets spéciaux', [createElement('p', undefined, `${dungeon.inventory.special.fragments} fragment(s) de signature`)]),
      group('Objets de quête', dungeon.inventory.questItems.length ? dungeon.inventory.questItems.map((item) => createElement('p', undefined, item)) :
        [createElement('p', 'muted', 'Aucun objet de quête à remettre.')]));
    const equipmentPanel = group(`Équipement de ${dungeon.hero.name}`, equipment);
    equipmentPanel.classList.add('inventory-equipment');
    section.append(grid, equipmentPanel);
    return section;
  }

  function renderTravel(world) {
    const section = createElement('section', 'jrpg-page jrpg-encounter');
    if (!world.travel) return section;
    section.append(createHeading(world.travel.title, 'Rencontre sur la route'),
      createElement('p', undefined, world.travel.text),
      actionGroup('Votre décision', world.travel.choices, (action) => surfaceControl(world, action)));
    return section;
  }

  return { renderMap, renderSettlement, renderCity, renderService, renderJournal, renderInventory, renderTravel };
}
