import { createElement } from '../ui/dom.js';

const DESTINATIONS = [
  ['open-slave-rooms', 'Quartiers des résidents', 'Habitants', 'Consultez les résidents et gérez leurs chambres.', ''],
  ['open-buildings', 'Bâtiments et atelier', 'Construction', 'Développez le domaine et fabriquez vos équipements.', ''],
  ['open-amenities', 'Aménagements', 'Services', 'Accédez aux aménagements du donjon.', ''],
  ['open-dungeon-manager', 'Gérer le Donjon', 'Défense', 'Organisez vos étages, assignez vos gardiens et préparez vos pièges.', 'dungeon-card'],
];

function findAction(actions, id) { return actions?.find((action) => action.id === id); }

const DAY_START_MINUTE = 8 * 60;
const DAY_END_MINUTE = 20 * 60;

function cyclePosition(world) {
  if (world?.phase === 'Invasion' || world?.phase === 'Aube') return 1;
  const [hours, minutes] = (world?.hour ?? '').split(':').map(Number);
  if (!Number.isFinite(hours) || !Number.isFinite(minutes)) return 0;
  return Math.max(0, Math.min(1, (hours * 60 + minutes - DAY_START_MINUTE) / (DAY_END_MINUTE - DAY_START_MINUTE)));
}

function cyclePoint(progress) {
  const t = progress;
  const inverse = 1 - t;
  return {
    x: 40 + 520 * t,
    y: inverse ** 3 * 148 + 3 * inverse ** 2 * t * -10 + 3 * inverse * t ** 2 * -10 + t ** 3 * 148,
  };
}

export function createDashboardView({ createDungeonAction }) {
  function renderDashboard(
    dungeon,
    title = dungeon.view === 'main-menu' ? 'Royaume Déchu · Menu principal' : 'Centre de commandement',
  ) {
    const section = createElement('section', 'helliyard-dashboard');
    const heading = createElement('div', 'page-heading');
    const headingCopy = createElement('div');
    headingCopy.append(createElement('span', 'eyebrow', 'Votre domaine'), createElement('h2', undefined, title));
    heading.append(headingCopy, createElement('span', 'muted', 'Préparer · Développer · Défendre'));

    const grid = createElement('div', 'helliyard-grid');
    const cycle = createElement('section', 'helliyard-panel cycle-panel');
    const cycleHead = createElement('div', 'cycle-head');
    const cycleTitle = createElement('div');
    const world = dungeon.world ?? {};
    const phase = world.phase ?? 'Journée';
    const point = cyclePoint(cyclePosition(world));
    cycleTitle.append(createElement('span', 'eyebrow', 'Cycle du domaine'), createElement('h2', undefined, `Jour ${dungeon.day} — ${phase}`));
    cycleHead.append(cycleTitle, createElement('span', 'phase-badge', `${world.hour ?? '08:00'} · ${dungeon.difficulty} · Menace ${dungeon.threat}`));
    cycle.append(cycleHead);

    const arc = createElement('div', 'arc-wrap');
    arc.innerHTML = `<svg viewBox="0 0 600 175" role="img" aria-label="Cycle du domaine : ${phase}, ${world.hour ?? '08:00'}"><defs><linearGradient id="hub-day-night" x1="0" x2="1"><stop offset="0" stop-color="#d5b577"/><stop offset=".55" stop-color="#d47a65"/><stop offset="1" stop-color="#a88bde"/></linearGradient></defs><line x1="20" y1="148" x2="580" y2="148" stroke="#39303c"/><line x1="300" y1="22" x2="300" y2="148" stroke="#39303c" stroke-dasharray="3 5"/><text x="40" y="167" fill="#a69ca8" font-size="10" text-anchor="middle">AUBE</text><text x="300" y="167" fill="#a69ca8" font-size="10" text-anchor="middle">CRÉPUSCULE</text><text x="560" y="167" fill="#a88bde" font-size="10" text-anchor="middle">NUIT</text><path d="M40 148 C 150 -10, 450 -10, 560 148" fill="none" stroke="#261e2c" stroke-width="10" stroke-linecap="round"/><path d="M40 148 C 150 -10, 450 -10, 560 148" fill="none" stroke="url(#hub-day-night)" stroke-width="3" stroke-linecap="round" stroke-dasharray="2 7"/><circle cx="${point.x.toFixed(1)}" cy="${point.y.toFixed(1)}" r="9" fill="#f3d8a0" stroke="#16131d" stroke-width="3"/></svg><div class="cycle-legend"><span><b>${phase}</b> · ${world.hour ?? '08:00'} · gestion, recrutement & préparation</span><span><b>Après la journée</b> · assaut nocturne et rapport à l’aube</span></div>`;
    cycle.append(arc);

    const verdictBox = createElement('div', 'verdict-box');
    verdictBox.append(createElement('p', undefined, dungeon.threat > 0
      ? 'Une menace est signalée. Consultez vos défenses et les événements du domaine avant de terminer la journée.'
      : 'Aucune menace signalée. Préparez le domaine avant la nuit ; le niveau de menace ne garantit pas l’absence de raid.'));
    if (dungeon.event?.title && dungeon.event.title !== 'No Events') verdictBox.append(createElement('p', 'muted', `${dungeon.event.title} — ${dungeon.event.description ?? ''}`));
    cycle.append(verdictBox);
    const endDay = findAction(dungeon.actions, 'end-day');
    if (endDay) {
      const endDayRow = createElement('div', 'endday-row');
      endDayRow.append(createElement('small', 'muted', `Ressources disponibles : ${dungeon.energy} énergie · ${dungeon.mana} mana.`), createDungeonAction(endDay));
      cycle.append(endDayRow);
    }

    const side = createElement('aside', 'side-col');
    const news = createElement('section', 'helliyard-panel news-panel');
    const newsHead = createElement('div', 'news-head');
    newsHead.append(createElement('h2', undefined, 'Nouvelles du donjon'), createElement('small', 'muted', `${dungeon.news?.length ?? 0} alerte${(dungeon.news?.length ?? 0) > 1 ? 's' : ''}`));
    const newsList = createElement('ul');
    for (const item of dungeon.news ?? []) { const entry = createElement('li'); entry.append(createElement('small', undefined, `Jour ${dungeon.day}`), createElement('span', undefined, item)); newsList.append(entry); }
    if (newsList.children.length === 0) newsList.append(createElement('li', 'empty', 'Rien à signaler pour le moment.'));
    news.append(newsHead, newsList);
    const reputation = createElement('section', 'helliyard-panel reputation-panel');
    const repRow = createElement('div', 'rep-row');
    repRow.append(createElement('h2', undefined, 'Réputation'), createElement('strong', undefined, `${dungeon.reputation} / ${dungeon.reputationGoal}`));
    const track = createElement('div', 'rep-track'); const fill = createElement('span');
    fill.style.width = `${Math.min(100, (dungeon.reputation / Math.max(1, dungeon.reputationGoal)) * 100)}%`; track.append(fill);
    reputation.append(repRow, track, createElement('small', 'muted', `Encore ${Math.max(0, dungeon.reputationGoal - dungeon.reputation)} de réputation pour progresser.`));
    side.append(news, reputation); grid.append(cycle, side);

    const label = createElement('div', 'section-label');
    label.append(createElement('h3', undefined, 'Quartiers de Helliyard'));
    const destinations = createElement('div', 'destinations');
    for (const [id, name, tag, description, className] of DESTINATIONS) {
      const action = findAction(dungeon.actions, id); if (!action) continue;
      const card = createElement('div', `destination ${className}`.trim());
      card.append(createDungeonAction({ ...action, label: `${name} · ${tag}` }));
      const button = card.querySelector('button');
      button.innerHTML = `<span class="dest-top"><strong>${name}</strong><span class="dest-tag">${tag}</span></span><span class="dest-description">${description}</span><span class="dest-go">Ouvrir ›</span>`;
      destinations.append(card);
    }
    section.append(heading, grid, label, destinations);
    const research = findAction(dungeon.actions, 'upgrade-research');
    if (research) section.append(createDungeonAction(research));
    const skip = findAction(dungeon.actions, 'skip-tutorial');
    if (skip) section.append(createDungeonAction(skip));
    return section;
  }
  return { renderDashboard };
}
