import { createElement } from './dom.js';

// Les événements du serveur restent dans leurs journaux. Les retours de
// commande sont liés à la position du journal au moment de la réponse.
export function createHistory(limit = 100) {
  const entries = [];
  return {
    entries,
    add(entry) {
      if (entry.id && entries.some(item => item.id === entry.id)) return;
      entries.push(entry);
      if (entries.length > limit) entries.shift();
    },
    clear() { entries.length = 0; },
  };
}

export function scrollAnchor(list) {
  if (!list || list.scrollHeight - list.scrollTop - list.clientHeight <= 4) return null;
  return list.scrollTop;
}

export function createEventLog(screen) {
  const history = createHistory();
  const panel = createElement('details', 'realm-log');
  const summary = createElement('summary');
  const filter = createElement('select', 'text-input');
  filter.setAttribute('aria-label', 'Filtrer les événements');
  for (const label of ['Tout', 'Domaine', 'Dialogue', 'Combat', 'Refus']) {
    filter.append(createElement('option', undefined, label));
  }
  const list = createElement('ol');
  list.tabIndex = 0;
  panel.append(summary, filter, list);
  screen.before(panel);
  const context = createElement('p', 'realm-context');
  context.setAttribute('role', 'status');
  context.hidden = true;
  panel.after(context);
  function clearContext() {
    context.hidden = true;
    context.textContent = '';
  }
  screen.addEventListener('change', clearContext);
  screen.addEventListener('input', clearContext);
  let current;
  let encounter;
  let sequence = 0;
  let anchor = null;
  let battleOpen = true;

  function draw() {
    summary.textContent = 'Événements · ' + history.entries.length;
    const top = scrollAnchor(list);
    list.replaceChildren();
    if (!panel.open) return;
    for (const entry of history.entries) {
      if (filter.value !== 'Tout' && filter.value !== entry.category) continue;
      const row = createElement('li');
      row.append(createElement('small', undefined, entry.label), entry.message);
      list.append(row);
    }
    if (!list.children.length) list.append(createElement('li', undefined, 'Aucun événement pour cette sélection.'));
    if (panel.open) list.scrollTop = top ?? list.scrollHeight;
  }
  filter.addEventListener('change', draw);
  panel.addEventListener('toggle', () => {
    if (panel.open) clearContext();
    draw();
  });
  draw();

  function report(message, options = {}) {
    const battle = options.battle ?? Boolean(encounter);
    const category = options.refused ? 'Refus' : options.category ?? (battle ? 'Combat' : 'Domaine');
    const day = current?.day;
    history.add({ message, category, id: options.id, encounter: battle ? encounter : null,
      label: [day && 'J' + day, current?.world.hour, category, battle && current?.world.location].filter(Boolean).join(' · ') });
    if (options.refused) {
      context.textContent = 'Action refusée · ' + message;
      context.hidden = false;
    }
    draw();
  }

  const journal = () => screen.querySelector('.raid-events, .battle-journal-compact .jrpg-log');
  function beforeRender(dungeon) {
    const previous = journal();
    const key = dungeon.view === 'urban-combat' ? 'ville-' + dungeon.urbanBattle?.npcId :
      dungeon.view === 'raid' ? 'raid-' + dungeon.day : null;
    if (key !== current?.key) {
      encounter = key ? ++sequence : null;
      anchor = null;
      battleOpen = true;
      context.hidden = true;
    } else if (previous) {
      anchor = scrollAnchor(previous);
      battleOpen = previous.closest('details').open;
    }
    for (const event of [...(dungeon.workforce?.log ?? [])].reverse()) {
      if (!history.entries.some(entry => entry.id === event.id)) {
        report(event.message, { id: event.id, battle: false });
      }
    }
    const missions = dungeon.missions?.missions ?? [];
    if (current) {
      for (const mission of missions) {
        if (!mission.result || current.finished.has(mission.id)) continue;
        const outcome = mission.result.attempted === false ? 'annulée' : mission.result.outcome === 'success' ? 'réussie' : 'échouée';
        report('Mission ' + outcome + ' · ' + (mission.agentNames ?? [mission.agentId]).join(', '),
          { id: 'mission-' + mission.id, battle: false });
      }
      if (current.day !== dungeon.day && dungeon.event?.title) {
        report('Jour ' + dungeon.day + ' · ' + dungeon.event.title, { id: 'day-' + dungeon.day, battle: false });
      }
    }
    current = { day: dungeon.day, world: dungeon.world, key,
      finished: new Set(missions.filter(mission => mission.result).map(mission => mission.id)) };
  }

  function afterRender() {
    const log = journal();
    if (!encounter || !log) return;
    log.tabIndex = 0;
    log.closest('details').open = battleOpen;
    const serverRows = [...log.children];
    for (const entry of history.entries) {
      if (entry.encounter !== encounter) continue;
      entry.offset ??= serverRows.length;
      const item = createElement('li', 'command-feedback', entry.label + ' · ' + entry.message);
      log.insertBefore(item, serverRows[entry.offset] ?? null);
    }
    log.scrollTop = anchor ?? log.scrollHeight;
  }
  return { report, beforeRender, afterRender,
    clearContext,
    reset() {
      history.clear();
      current = encounter = null;
      filter.selectedIndex = 0;
      context.hidden = true;
      panel.open = false;
      draw();
    },
  };
}
