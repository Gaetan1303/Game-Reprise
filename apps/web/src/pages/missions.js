import { attachDisabledReason, createElement, createHeading } from '../ui/dom.js';

const LABELS = {
  'local-recon': 'Reconnaissance locale', gather: 'Collecte', ruins: 'Exploration des ruines',
  'road-watch': 'Surveillance des routes', survivors: 'Recherche de survivants', 'deep-recon': 'Reconnaissance profonde',
  'urban-observe': 'Observer la ville', 'urban-investigate': 'Enquêter sur les factions', 'urban-infiltrate': 'S’infiltrer en ville',
  counterintel: 'Contre-espionnage', 'urban-steal': 'Voler en ville', 'underworld-takeover': 'Prendre un réseau des bas-fonds',
};
const TOPICS = { patrols: 'Patrouilles', factions: 'Factions', contacts: 'Contacts' };
const DISCOVERY = { rumored: 'Rumeur', controlled: 'Sous votre contrôle' };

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
  const target = createElement('select', 'character-filter');
  target.setAttribute('aria-label', 'Réseau visé');
  target.hidden = true;
  for (const network of data.underworld ?? []) {
    const option = createElement('option', undefined, `${network.label}${network.takeover.available ? '' : ' (indisponible)'}`);
    option.value = network.id;
    option.disabled = !network.takeover.available;
    target.append(option);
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
  const startControl = createElement('div', 'action-wrap');
  startControl.append(start);
  const setReason = attachDisabledReason(startControl, start);
  let submitting = false;
  function refresh() {
    const def = data.catalogue.find(entry => entry.kind === kind.value);
    const affordable = def !== undefined && BigInt(dungeon.gold) >= BigInt(def.cost);
    const takeover = kind.value === 'underworld-takeover';
    target.hidden = !takeover;
    const teamBonus = Math.min(data.teamBonus?.max ?? 0, Math.max(0, selected.size - 1) * (data.teamBonus?.perMember ?? 0));
    const chance = def === undefined ? 0 : Math.max(5, Math.min(95, def.success + teamBonus));
    const targetOk = !takeover || (target.value !== '' && !target.selectedOptions[0]?.disabled);
    open.disabled = !data.agents.length || !def;
    open.textContent = selected.size ? `Équipe · ${selected.size} sélectionné(s)` : 'Composer l’équipe';
    detail.textContent = def ? [
      `${def.minutes} min · ${def.cost} or · Réussite : ${chance}%${def.networkBonus ? ` (réseaux +${def.networkBonus})` : ''}${teamBonus ? ` (équipe +${teamBonus})` : ''}`,
      `En cas de réussite : ${def.reward} or · 10 XP par résident`,
      def.loot?.materials ? `+${def.loot.materials} matériau(x), selon la place en réserve` : '',
      def.loot?.manaPhials ? `Bonus si réussite et découverte (${def.event}% pour la découverte) : ${def.loot.manaPhials} fiole de mana` : `Événement : ${def.event}%`,
    ].filter(Boolean).join(' · ') : 'Aucune mission disponible.';
    const capacityReached = data.activeCount >= data.capacity;
    const reason = capacityReached ? `Capacité de missions atteinte (${data.activeCount}/${data.capacity}).` : '';
    start.disabled = submitting || capacityReached || selected.size === 0 || !affordable || !targetOk;
    setReason(!start.disabled || submitting ? '' : reason || (!affordable ? 'Or insuffisant.' :
      !targetOk ? 'Choisissez un réseau disponible.' : 'Sélectionnez un agent.'));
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
  target.addEventListener('change', refresh);
  start.addEventListener('click', async () => {
    submitting = true;
    refresh();
    try {
      await runDungeonAction({ id: 'mission-start', payload: { agentIds: [...selected], kind: kind.value, version: dungeon.version, ...(kind.value === 'underworld-takeover' ? { targetId: target.value } : {}) } });
    } finally {
      submitting = false;
      refresh();
    }
  });
  form.append(kind, target, open, startControl);
  section.append(form, detail, dialog);
  refresh();
  if (!data.agents.length) section.append(createElement('p', 'room-meta', 'Aucun résident disponible.'));
  section.append(createElement('h3', undefined, 'Renseignements'));
  if (!data.intelligence?.length) section.append(createElement('p', 'room-meta', 'Aucune piste pour le moment : observez ou enquêtez en ville.'));
  for (const report of data.intelligence ?? []) {
    const card = createElement('article', 'slave-card');
    card.append(createElement('h4', undefined, `Piste : ${TOPICS[report.topic] ?? report.topic}`));
    card.append(createElement('p', 'room-meta', `${report.freshness === 'expired' ? 'Périmée' : 'Fraîche'} · reçue ${missionDate(report.deliveredAt)} · valable jusqu’à ${missionDate(report.expiresAt)}`));
    card.append(createElement('p', 'room-meta', 'Rumeur non vérifiée : à confirmer avant d’agir.'));
    section.append(card);
  }
  section.append(createElement('h3', undefined, 'Bas-fonds'));
  if (!data.underworld?.length) section.append(createElement('p', 'room-meta', 'Aucun réseau repéré. Enquêtez ou infiltrez-vous pour en découvrir.'));
  for (const network of data.underworld ?? []) {
    const card = createElement('article', 'slave-card');
    card.append(createElement('h4', undefined, `${network.label} · ${DISCOVERY[network.discovery] ?? network.discovery}`));
    card.append(createElement('p', 'room-meta', `Rapports réussis : ${network.evidenceMissionIds.length} / ${network.takeover.requiredEvidence} requis pour tenter une prise`));
    card.append(createElement('p', 'room-meta', network.discovery === 'controlled' ? (network.compromised ? `Compromis : avantages suspendus tant que la ville est en alerte. Contrôle jusqu’au ${missionDate(network.controlledUntil)}.` : `Avantage : ${network.benefit} Contrôle jusqu’au ${missionDate(network.controlledUntil)}.`) : network.takeover.inProgress ? 'Prise en cours.' : network.takeover.available ? 'Prise possible : choisissez « Prendre un réseau des bas-fonds ».' : 'Il faut davantage de rapports réussis.'));
    section.append(card);
  }
  const counter = data.counterintelligence;
  if (counter) {
    section.append(createElement('h3', undefined, 'Contre-espionnage'));
    section.append(createElement('p', 'room-meta', `Vigilance de la ville : ${Math.round(counter.vigilance)} / 100`));
    for (const entry of counter.agents) {
      section.append(createElement('p', 'room-meta', `${entry.name} : soupçon ${Math.round(entry.suspicion)} / 100`));
    }
  }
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
      card.append(createElement('p', 'room-meta', `Échéance : ${missionDate(mission.dueAt)} · Réussite : ${mission.successChance}%`));
      if (mission.targetId) card.append(createElement('p', 'room-meta', `Réseau visé : ${(data.underworld ?? []).find(n => n.id === mission.targetId)?.label ?? mission.targetId}`));
      if (mission.result) {
        card.append(createElement('p', 'room-meta', mission.result.attempted === false ? 'Mission non effectuée (équipe indisponible)' : mission.result.outcome === 'success' ? 'Réussite' : 'Échec'));
        if (mission.result.outcome === 'success') card.append(createElement('p', 'room-meta', `Récompense : ${mission.goldReward ?? 0} or · 10 XP par résident`));
        else if (mission.result.attempted === false) card.append(createElement('p', 'room-meta', '0 XP par résident'));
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
