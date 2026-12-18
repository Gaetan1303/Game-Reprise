import { createElement, createHeading } from '../ui/dom.js';

const LABELS = {
  'local-recon': 'Reconnaissance locale', gather: 'Collecte', ruins: 'Exploration des ruines',
  'road-watch': 'Surveillance des routes', survivors: 'Recherche de survivants', 'deep-recon': 'Reconnaissance profonde',
};

export function missionDate(minute) {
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
  section.append(createElement('p', 'room-meta', `${data.activeCount} missions actives · ${data.agents.length} résidents disponibles`));
  const form = createElement('div', 'character-toolbar');
  const kind = createElement('select', 'character-filter');
  kind.setAttribute('aria-label', 'Type de mission');
  for (const entry of data.catalogue) {
    const option = createElement('option', undefined, LABELS[entry.kind] ?? entry.kind);
    option.value = entry.kind;
    kind.append(option);
  }
  const detail = createElement('p', 'room-meta');
  const dialog = createElement('dialog', 'battle-action-dialog');
  dialog.setAttribute('aria-label', 'Composer l’équipe');
  const open = createElement('button', 'action-button', 'Composer l’équipe');
  open.type = 'button';
  open.addEventListener('click', () => dialog.showModal());
  const close = createElement('button', 'action-button', 'Fermer');
  close.type = 'button';
  close.addEventListener('click', () => dialog.close());
  const choices = createElement('div', 'battle-action-dialog-choices');
  const selected = new Set();
  const start = createElement('button', 'action-button', 'Envoyer en mission');
  start.type = 'button';
  let submitting = false;
  function refresh() {
    const def = data.catalogue.find(entry => entry.kind === kind.value);
    const affordable = def !== undefined && BigInt(dungeon.gold) >= BigInt(def.cost);
    open.disabled = !data.agents.length || !def;
    open.textContent = selected.size ? `Équipe · ${selected.size} sélectionné(s)` : 'Composer l’équipe';
    detail.textContent = def ? [
      `${def.minutes} min · ${def.cost} or · Réussite : ${def.success}%`,
      `En cas de réussite : ${def.reward} or · 10 XP par résident`,
      def.loot?.materials ? `+${def.loot.materials} matériau(x), selon la place en réserve` : '',
      def.loot?.manaPhials ? `Bonus si réussite et découverte (${def.event}% pour la découverte) : ${def.loot.manaPhials} fiole de mana` : `Événement : ${def.event}%`,
      affordable ? '' : 'Or insuffisant.',
    ].filter(Boolean).join(' · ') : 'Aucune mission disponible.';
    start.disabled = submitting || selected.size === 0 || !affordable;
  }
  for (const entry of data.agents) {
    const label = createElement('label', 'room-meta');
    const box = createElement('input');
    box.type = 'checkbox';
    box.addEventListener('change', () => {
      if (box.checked) selected.add(entry.id);
      else selected.delete(entry.id);
      refresh();
    });
    label.append(box, createElement('span', undefined, entry.name));
    choices.append(label);
  }
  dialog.append(createElement('h3', undefined, 'Résidents disponibles'), choices, close);
  kind.addEventListener('change', refresh);
  start.addEventListener('click', async () => {
    submitting = true;
    refresh();
    try {
      await runDungeonAction({ id: 'mission-start', payload: { agentIds: [...selected], kind: kind.value, version: dungeon.version } });
    } finally {
      submitting = false;
      refresh();
    }
  });
  form.append(kind, open, start);
  section.append(form, detail, dialog);
  refresh();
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
      card.append(createElement('p', 'room-meta', `Équipe : ${(mission.agentNames ?? [mission.agentId]).join(', ')}`));
      card.append(createElement('p', 'room-meta', `Échéance : ${missionDate(mission.dueAt)}`));
      if (mission.result) {
        card.append(createElement('p', 'room-meta', mission.result.outcome === 'success' ? 'Réussite' : 'Échec'));
        if (mission.result.outcome === 'success') card.append(createElement('p', 'room-meta', `Récompense : ${mission.goldReward ?? 0} or · 10 XP par résident`));
        else card.append(createElement('p', 'room-meta', '2 XP par résident'));
        if (mission.result.loot?.materials) card.append(createElement('p', 'room-meta', `Matériaux versés en réserve : ${mission.result.loot.materials}`));
        if (mission.result.loot?.manaPhials) card.append(createElement('p', 'room-meta', `Fioles de mana versées en inventaire : ${mission.result.loot.manaPhials}`));
        if (mission.result.eventId) card.append(createElement('p', 'room-meta', data.events?.find(e => e.missionId === mission.id)?.summary ?? 'Découverte locale signalée.'));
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
