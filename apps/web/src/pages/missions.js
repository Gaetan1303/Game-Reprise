import { createElement, createHeading } from '../ui/dom.js';

const LABELS = {
  'local-recon': 'Reconnaissance locale', gather: 'Collecte', ruins: 'Exploration des ruines',
  'road-watch': 'Surveillance des routes', survivors: 'Recherche de survivants', 'deep-recon': 'Reconnaissance profonde',
};

function worldDate(minute) {
  const day = Math.floor(minute / 1440) + 1;
  const hour = String(Math.floor(minute % 1440 / 60)).padStart(2, '0');
  const min = String(minute % 60).padStart(2, '0');
  return `Jour ${day}, ${hour}:${min}`;
}

export function renderMissions(dungeon, runDungeonAction) {
  const section = createElement('section', 'game-section');
  section.append(createHeading('Expéditions', 'Missions des résidents'));
  const data = dungeon.missions;
  if (!data) {
    section.append(createElement('p', 'room-meta', 'Service de missions indisponible.'));
    return section;
  }
  section.append(createElement('p', 'room-meta', `${data.activeCount} / ${data.capacity} missions actives`));
  const form = createElement('div', 'character-toolbar');
  const agent = createElement('select', 'character-filter');
  agent.setAttribute('aria-label', 'Résident disponible');
  for (const entry of data.agents) {
    const option = createElement('option', undefined, entry.name);
    option.value = entry.id;
    agent.append(option);
  }
  const kind = createElement('select', 'character-filter');
  kind.setAttribute('aria-label', 'Type de mission');
  for (const entry of data.catalogue) {
    const option = createElement('option', undefined, LABELS[entry.kind] ?? entry.kind);
    option.value = entry.kind;
    kind.append(option);
  }
  const detail = createElement('p', 'room-meta');
  function updateDetail() {
    const def = data.catalogue.find(entry => entry.kind === kind.value);
    detail.textContent = def ? `${def.minutes} min · Réussite : ${def.success}% · Événement : ${def.event}%` : 'Aucune mission disponible.';
  }
  kind.addEventListener('change', updateDetail);
  updateDetail();
  const start = createElement('button', 'action-button', 'Envoyer en mission');
  start.type = 'button';
  start.disabled = !data.agents.length || !data.catalogue.length || data.activeCount >= data.capacity;
  start.addEventListener('click', async () => {
    start.disabled = true;
    try {
      await runDungeonAction({ id: 'mission-start', payload: { agentId: agent.value, kind: kind.value, version: dungeon.version } });
    } finally { start.disabled = false; }
  });
  form.append(agent, kind, start);
  section.append(form, detail);
  if (!data.agents.length) section.append(createElement('p', 'room-meta', 'Aucun résident disponible.'));
  for (const [heading, entries] of [
    ['En cours', data.missions.filter(m => !m.result)],
    ['Rapports', data.missions.filter(m => m.result && !m.result.archived)],
    ['Archives', data.missions.filter(m => m.result?.archived)],
  ]) {
    section.append(createElement('h3', undefined, heading));
    if (!entries.length) section.append(createElement('p', 'room-meta', 'Aucune mission.'));
    for (const mission of entries) {
      const card = createElement('article', 'slave-card');
      card.append(createElement('h4', undefined, LABELS[mission.kind] ?? mission.kind));
      card.append(createElement('p', 'room-meta', `Agent : ${data.agents.find(a => a.id === mission.agentId)?.name ?? mission.agentId}`));
      card.append(createElement('p', 'room-meta', `Échéance : ${worldDate(mission.dueAt)}`));
      if (mission.result) {
        card.append(createElement('p', 'room-meta', mission.result.outcome === 'success' ? 'Réussite' : 'Échec'));
        if (mission.result.eventId) card.append(createElement('p', 'room-meta', 'Découverte locale signalée.'));
        if (!mission.result.archived) {
          const archive = createElement('button', 'action-button', 'Archiver');
          archive.type = 'button';
          archive.addEventListener('click', async () => {
            archive.disabled = true;
            try {
              await runDungeonAction({ id: 'mission-archive', payload: { missionId: mission.id, version: dungeon.version } });
            } finally { archive.disabled = false; }
          });
          card.append(archive);
        }
      }
      section.append(card);
    }
  }
  return section;
}
