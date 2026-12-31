import { attachDisabledReason, createElement, createHeading } from '../ui/dom.js';
import { createPortrait } from '../ui/portrait.js';
import { FACTIONS, NPCS } from './world-codex.js';

const PAGE_META = {
  villages: ['Villages', 'Lieux rattachés aux factions et aux failles'],
  church: ['Église de l’Aube Blanche', 'Soins, bénédictions, confession et purification'],
  merchants: ['Marchands', 'Commerce de la ville, des failles et des frontières'],
  factions: ['Fiches des factions', 'Géopolitique du Royaume Déchu'],
  'faction-war': ['Guerre des factions', 'Relations, influence et camps de la ville'],
  npcs: ['Personnages', 'Interlocuteurs connus et figures du lore'],
  sewer: ['L’Égout', 'Refuge, corruption et première étape de conquête'],
  'world-map': ['Carte du monde', 'Trois couches reliées par les failles'],
};

const CHURCH = [
  ['Mère Séraphine', 'Haute Prêtresse', 'Bénédictions et direction du clergé.'],
  ['Sœur Liane', 'Prêtresse guérisseuse', 'Soins et accueil des blessés.'],
  ['Père Anselme', 'Prêtre confesseur', 'Confession, offrandes et écoute.'],
  ['Frère Aldous', 'Exorciste', 'Purification et lutte contre la corruption.'],
];

const MERCHANTS = [
  ['Place des marchands', 'Commerce local', 'Les offres réelles sont exposées par la boutique de la ville.'],
  ['Marché aux esclaves', 'Marché actif', 'Les offres et prix sont fournis par marketStock.'],
  ['Emporium arcanique', 'Magie', 'Les sorts disponibles et leurs coûts proviennent du DTO de localisation.'],
  ['Marché noir des portails', 'Lore', 'Contrebande, classes et passages entre les mondes.'],
];

function cards(items, className = 'world-page-grid') {
  const grid = createElement('div', className);
  for (const [title, subtitle, text] of items) {
    const card = createElement('article', 'world-page-card');
    card.append(createElement('h3', undefined, title), createElement('small', 'muted', subtitle), createElement('p', undefined, text));
    grid.append(card);
  }
  return grid;
}

const NPC_ALLEGIANCE_LABELS = {
  holder: 'Liée à son détenteur',
  contested: 'Contestée',
  hero: 'À toi (dette)',
  geass: 'Volée par le Geass',
};

function ntrMeter(label, value, max = 100) {
  const meter = createElement('div', 'ntr-meter');
  meter.append(createElement('span', 'ntr-meter-label', `${label} · ${Math.max(0, Math.ceil(value))}/${max}`));
  const progress = createElement('progress');
  progress.max = max;
  progress.value = Math.max(0, value);
  progress.setAttribute('aria-label', label);
  meter.append(progress);
  return meter;
}

function ntrButton(deps, id, payload, label, enabled, why) {
  const button = createElement('button', 'action-button ntr-action', label);
  button.disabled = !enabled;
  if (!enabled) button.dataset.reason = why;
  button.addEventListener('click', async () => {
    if (button.disabled) return;
    button.disabled = true;
    try { await deps.runNpcAction(id, payload); }
    finally { button.disabled = !enabled; }
  });
  return button;
}

function renderNtrCard(deps, npc) {
  const card = createElement('article', 'world-page-card ntr-card');
  card.append(
    createElement('h3', undefined, npc.name),
    createElement('small', 'muted', `${npc.role ?? 'PNJ'} · ${npc.stageLabel} · ${NPC_ALLEGIANCE_LABELS[npc.allegiance] ?? npc.allegiance}${npc.dead ? ' · morte' : ''}${npc.corrupted ? ' · corrompue (messe noire)' : npc.psycheBroken ? ' · psyché brisée' : ''}`),
  );
  card.append(createPortrait({
    src: npc.profileImage,
    alt: `Portrait de ${npc.name}`,
    className: 'ntr-profile-image',
    placeholder: `Portrait de ${npc.name} indisponible`,
  }));
  if (npc.lustActs?.length) {
    const scenes = createElement('details', 'ntr-lust-scenes');
    scenes.append(createElement('summary', undefined, 'Scènes LUST'));
    const gallery = createElement('div', 'ntr-lust-gallery');
    for (const scene of npc.lustActs) {
      const figure = createElement('figure');
      figure.append(
        createPortrait({ src: scene.image, alt: `Scène ${scene.act} · ${npc.name}`, className: 'ntr-scene-image' }),
        createElement('figcaption', undefined, scene.act),
      );
      gallery.append(figure);
    }
    scenes.append(gallery);
    card.append(scenes);
  }
  if (npc.lastLocation) card.append(createElement('p', 'muted', `Dernière localisation · ${npc.lastLocation}`));
  if (npc.socialRelation) card.append(createElement('p', 'npc-social-context', `Méfiance · ${npc.socialRelation.suspicionLabel} · ${npc.socialRelation.suspicion}/100`));
  const gauges = createElement('div', 'ntr-gauges');
  gauges.append(
    ntrMeter('Attachement', npc.attachment),
    ntrMeter('Convoitise', npc.convoitise),
    ntrMeter('LUST', npc.lust ?? 0),
    ntrMeter('Discrétion', npc.discretion),
    ntrMeter('Suspicion', npc.suspicion),
    ntrMeter('Psyché', npc.psyche ?? 0),
  );
  card.append(gauges);
  const actions = createElement('div', 'ntr-actions');
  const blocked = npc.accessReason || (npc.dead ? 'Ce personnage est décédé.' : '');
  const attack = ntrButton(deps, 'urban-start', { npcId: npc.npcId }, 'Attaquer', !blocked && npc.urbanAttackAvailable, blocked || npc.urbanAttackReason || 'Combat indisponible ici.');
  const talk = createElement('button', 'action-button ntr-action dialogue-open', 'Discuter');
  talk.type = 'button';
  talk.disabled = Boolean(blocked) || typeof deps.openDialogue !== 'function';
  if (blocked) talk.dataset.reason = blocked;
  talk.addEventListener('click', async () => {
    if (talk.disabled) return;
    talk.disabled = true;
    try { await deps.openDialogue(npc.npcId); }
    finally { talk.disabled = Boolean(blocked); }
  });
  const hypnosis = npc.actions.find(action => action.id === 'hypnotize');
  const hypnotize = ntrButton(deps, 'npc-hypnotize', { npcId: npc.npcId }, 'Hypnotiser', !blocked && hypnosis?.enabled, blocked || hypnosis?.why || 'Pouvoir indisponible.');
  for (const button of [attack, talk, hypnotize]) {
    if (!button.dataset.reason) actions.append(button);
    else {
      const control = createElement('div', 'action-wrap');
      control.append(button);
      attachDisabledReason(control, button, button.dataset.reason);
      actions.append(control);
    }
  }
  card.append(actions);
  const cost = [hypnosis?.cost, hypnosis?.chance == null ? '' : hypnosis.chance + ' %'].filter(Boolean).join(' · ');
  if (cost) card.append(createElement('small', 'muted', cost));
  return card;
}

export function renderNtrPanel(dungeon, deps, showSettings = false) {
  const npcs = dungeon.npcs;
  const section = createElement('div', 'ntr-panel');
  const header = createElement('div', 'ntr-header');
  header.append(createElement('p', undefined, npcs.ntrEnabled
    ? 'Vol de PNJ actif : séduction, hypnose, infiltration, geass, break.'
    : 'Vol de PNJ désactivé : le recrutement passe par la dette.'));
  header.append(ntrButton(
    deps,
    'npc-setting',
    { ntr: !npcs.ntrEnabled },
    npcs.ntrEnabled ? 'Couper le vol de PNJ' : 'Activer le vol de PNJ',
    true,
    '',
  ));
  if (showSettings) section.append(header);
  if (showSettings && !npcs.ntrEnabled) {
    section.append(createElement('p', 'muted', 'Les quêtes et fiches restent intactes : la chaîne reprend où elle s’est arrêtée.'));
  }
  if (showSettings && !npcs.envyGazeOwned) {
    section.append(createElement('p', 'muted', 'Le talent « envy.trunk.gaze » (palier I d’Envie) ouvre le Geass.'));
  }
  const grid = createElement('div', 'world-page-grid');
  for (const npc of npcs.npcs) {
    grid.append(renderNtrCard(deps, npc, npcs.ntrEnabled));
  }
  if (grid.children.length) section.append(grid);
  else section.append(createElement('p', 'muted', 'Aucun personnage rencontré dans ce lieu.'));
  return section;
}


export function renderWorldPage(view, town, dungeon, deps = {}) {
  const [title, subtitle] = PAGE_META[view];
  const section = createElement('section', `game-section world-page world-page-${view}`);
  section.append(createHeading(title, subtitle));
  const context = createElement('div', 'world-page-context');
  context.append(createElement('span', 'eyebrow', 'État de campagne'), createElement('span', undefined, `Jour ${dungeon.day} · ${dungeon.name} · Menace ${dungeon.threat}`));
  section.append(context);
  if (view === 'factions') section.append(cards(FACTIONS));
  else if (view === 'npcs') {
    section.append(dungeon.npcs ? renderNtrPanel(dungeon, deps) : cards(NPCS));
  }
  else if (view === 'church') section.append(cards(CHURCH));
  else if (view === 'merchants') section.append(cards(MERCHANTS));
  else if (view === 'sewer') {
    section.append(cards([
      ['Refuge', 'État actuel', 'Le lore décrit l’égout comme le refuge initial du protagoniste.'],
      ['Corruption', 'Ville', town?.city ? `Chaos actuel : ${town.city.indicators.chaos.toFixed(2)} · Infamie : ${town.city.indicators.infamy}%` : 'Données de ville indisponibles.'],
      ['Progression', 'Tutoriel', 'Les étapes de conquête de la ville restent à connecter au scheduler du moteur.'],
    ]));
  } else if (view === 'faction-war') {
    section.append(cards([
      ['Camps de la ville', 'Couronne · Église · Chevaliers · Compagnie', 'Les relations et actions de guerre sont décrites dans factions.md.'],
      ['Influence', 'Données disponibles', town?.city ? `Influence ${town.city.indicators.influence}% · Stabilité ${town.city.indicators.stability}%` : 'Données indisponibles.'],
      ['Actions', 'À connecter', 'Financer, saboter et corrompre nécessitent encore un état de guerre persistant côté API.'],
    ]));
  } else {
    section.append(cards([
      ['Brèche-Sèche', 'Marches Sauvages', 'Domaine de départ, protégé par un masque d’interférences arcaniques.'],
      ['Surface', 'Tisseurs · ASU · Ouroboros', 'Monde humain traversé par les failles, les technologies et les pactes.'],
      ['Abysse', 'Conclave · Malakor', 'Dimension démoniaque, lignées, Bêtes Mythiques et Trône Cendré.'],
      ['Failles', 'Connexions', 'Les routes intermondes servent aux raiders, aux marchés et aux conflits.'],
    ]));
  }
  return section;
}
