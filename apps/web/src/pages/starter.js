import { awakeningFields } from '../ui/soul-sheet.js';
import { createElement, createArtwork, createHeading } from '../ui/dom.js';

const ORIGIN_AXIS_LABELS = { ESE: 'Essence', ESP: 'Esprit', TRA: 'Transfuge' };

const ORIGIN_AXIS_BY_PATH = {
  blood: 'ESE', beasts: 'ESE', laws: 'ESE',
  souls: 'ESP', mind: 'ESP',
  shadows: 'TRA', surface: 'TRA', void: 'TRA',
};

/** Enjeux de chaque voie fondamentale (canon : LORE-14). */
const ORIGIN_AXIS_INTROS = {
  ESE: 'L’Essence est la substance et le pouvoir : la Résonance Souveraine des lignées, l’énergie des pactes abyssaux. Les nobles y sont liés à une Bête unique — votre Cicatrice, elle, assemble.',
  ESP: 'L’Esprit est la conscience et le coût : volonté, mémoire, identité. Chaque essence absorbée tente d’imposer la sienne dans la Cicatrice.',
  TRA: 'Les Transfuges sont les parias : chevaliers déchus, savants renégats, sangs-mêlés des Marches. Ils apportent des savoirs interdits au prix de lourdes dettes.',
};

/** Promesses de jeu de chaque voie, dérivées des effets catalogués. */
const ORIGIN_PROFILES = {
  blood: { focus: 'Marquer les intrus, saigner les lignes adverses et transférer la vitalité vers vos défenseurs.' },
  beasts: { focus: 'Protéger les salles, ralentir et écraser — puis faire évoluer vos créatures vers des formes mythiques.' },
  laws: { focus: 'Piéger l’espace : runes d’entrave, sceaux d’interdiction et matrices dimensionnelles.' },
  souls: { focus: 'Invoquer des échos, lire les vestiges laissés par les morts et ancrer la cohérence du foyer.' },
  mind: { focus: 'Brouiller les esprits : illusions, lectures émotionnelles et influence résistible.' },
  shadows: { focus: 'Frapper depuis le Voile : furtivité, détection des menaces et dissimulation du domaine.' },
  surface: { focus: 'La magi-tech de la Surface : impulsion cinétique, diagnostics du domaine et automatisation.' },
  void: { focus: 'Le vide qui annule : dissipation, pactes et concepts fondamentaux — la voie la plus lourde.' },
};

const PATH_IMAGES = {
  blood: '/images/icons/mark_of_lust_icon.webp',
  beasts: '/images/icons/creature_icon.webp',
  souls: '/images/icons/witch_icon.webp',
  mind: '/images/icons/trance_icon.webp',
  laws: '/images/icons/spell_icon.webp',
  shadows: '/images/icons/thief_icon.webp',
  surface: '/images/icons/alchemist_icon.webp',
  void: '/images/misc/unknown.webp',
};

const SIN_IMAGES = {
  lust: '/images/icons/lust_icon.webp',
  gluttony: '/images/icons/grow_icon.webp',
  greed: '/images/icons/treasure_icon.webp',
  pride: '/images/icons/trophy_icon.webp',
  envy: '/images/icons/perception.webp',
  wrath: '/images/icons/fiery.webp',
  sloth: '/images/icons/drowsy_icon.webp',
};

const STAT_LABELS_FR = {
  strength: 'Force', magic: 'Magie', espionage: 'Espionnage',
  craft: 'Artisanat', diplomacy: 'Diplomatie', command: 'Commandement',
};

const STAT_DESCRIPTIONS_FR = {
  strength: 'Dégâts physiques, force et bris de défenses.',
  magic: 'Puissance des sorts, mana et défense magique.',
  espionage: 'Initiative, détection, furtivité et contre-mesures.',
  craft: 'Pièges, réparations, salles et équipement.',
  diplomacy: 'Négociation, recrutement et réduction des tensions.',
  command: 'Efficacité des alliés, coordination et défenses.',
};

const SIN_FALLBACK_LABELS = {
  lust: 'Luxure', gluttony: 'Gourmandise', greed: 'Avarice', pride: 'Orgueil',
  envy: 'Envie', wrath: 'Colère', sloth: 'Paresse',
};

function renderStatSummary(hero) {
  const stats = createElement('div', 'rpg-stat-grid');
  for (const stat of hero.stats ?? []) {
    const card = createElement('div', 'rpg-stat');
    card.append(
      createElement('span', undefined, STAT_LABELS_FR[stat.id] ?? stat.label ?? stat.id),
      createElement('strong', undefined, String(stat.value ?? 0)),
      createElement('small', undefined, STAT_DESCRIPTIONS_FR[stat.id] ?? stat.description ?? ''),
    );
    stats.append(card);
  }
  return stats;
}

function renderSinClasses(hero) {
  const section = createElement('section', 'lust-class-section');
  section.append(
    createElement('h3', undefined, 'Classes LUST — les sept péchés'),
    createElement('p', 'field-help', 'Les péchés sont une seconde progression. La Souillure débloque leurs talents, leurs bonus et leurs paliers ; elle ne remplace pas votre voie fondamentale.'),
  );
  const grid = createElement('div', 'lust-class-grid');
  const sin = hero.sin ?? {};
  const labels = sin.labels ?? SIN_FALLBACK_LABELS;
  const catalog = sin.catalog ?? [];
  for (const id of Object.keys(SIN_FALLBACK_LABELS)) {
    const firstTalent = catalog.find((talent) => talent.sinId === id && talent.sinTier === 1);
    const card = createElement('article', 'lust-class-card');
    const image = createElement('img');
    image.src = SIN_IMAGES[id];
    image.alt = labels[id] ?? SIN_FALLBACK_LABELS[id];
    image.loading = 'lazy';
    card.append(image, createElement('div', 'lust-class-copy'));
    const copy = card.lastElementChild;
    copy.append(
      createElement('small', undefined, 'Classe LUST'),
      createElement('h4', undefined, labels[id] ?? SIN_FALLBACK_LABELS[id]),
      createElement('p', undefined, firstTalent?.description ?? 'Talents de péché disponibles selon la Souillure.'),
    );
    const meta = createElement('div', 'lust-class-meta');
    meta.append(
      createElement('span', undefined, `Souillure · ${sin.taint?.[id] ?? 0}`),
      createElement('span', undefined, `Palier I · niveau ${sin.tierLevel?.[1] ?? 2}`),
    );
    if (firstTalent !== undefined) {
      meta.append(createElement('span', undefined, `Bonus : ${firstTalent.title}`));
      const effect = firstTalent.effects?.[0];
      if (effect !== undefined) meta.append(createElement('span', undefined, `${effect.axis} · ${effect.values.join(' / ')}`));
    }
    copy.append(meta);
    grid.append(card);
  }
  section.append(grid);
  return section;
}

const FIRST_SURVIVORS = [
  ['Kael', 'Servante · Gardienne de la Maison', 'Garde du corps d’élite, intendante du domaine et tutrice de l’ombre : elle veille sur votre survie physique et politique.'],
  ['Vaelen', 'Vétéran des Marches', 'Vétéran brisé portant la mémoire militaire des Marches : remparts, garnison et organisation défensive.'],
  ['Miri', 'Technicienne · ancienne transfuge d’Ouroboros', 'Ingénieuse et débrouillarde : artisanat, récupération de matériel et atelier.'],
  ['Frère Sylas', 'Scribe et archiviste', 'Conservateur des fragments d’histoire et des registres anciens de la Brèche.'],
];

const DIFFICULTY_PROFILES = {
  casual: { title: 'Décontractée', copy: 'Pour prendre la boucle en main : raids plus cléments, marges d’erreur larges.' },
  normal: { title: 'Normale', copy: 'L’équilibre prévu entre économie du jour et invasions de la nuit.' },
  brutal: { title: 'Brutale', copy: 'Raiders plus durs et plus nombreux : chaque négligence coûte cher.' },
};

/** Slide « L’aube des Marches » : bilan de la première nuit puis choix du destin. */
export function renderDestinySlide(dungeon, onChooseDifficulty) {
  const section = createElement('section', 'game-section starter-setup destiny-slide');
  section.append(createHeading('L’aube des Marches', 'Royaume Déchu · Le lendemain de la première nuit'));

  const report = dungeon.lastRaidReport ?? null;
  const recap = createElement('article', 'onboarding-panel');
  recap.append(createElement('h3', undefined, 'Bilan de la première nuit'));
  if (report !== null) {
    const metrics = createElement('div', 'origin-signature-list');
    for (const [label, value] of [
      ['Intrus', String(report.raiders)],
      ['Abattus', String(report.defeated)],
      ['Capturés', String(report.captured)],
      ['Or volé', report.goldStolen],
      ['Or raflé', report.goldEarned],
      ['Expérience', String(report.experienceEarned)],
      ['Réputation', `${report.reputationChange >= 0 ? '+' : ''}${report.reputationChange}`],
    ]) {
      metrics.append(createElement('span', 'origin-signature', `${label} · ${value}`));
    }
    recap.append(metrics);
  } else {
    recap.append(createElement('p', 'field-help', 'Aucun rapport de raid n’est disponible.'));
  }
  if (dungeon.storyFlags?.FLAG_PRAGMATIC_LORD === true) {
    recap.append(createElement('p', 'field-help', 'Votre choix : exploiter la manne que cette mystérieuse bienfaitrice vous envoie.'));
  } else if (dungeon.storyFlags?.FLAG_INVESTIGATE_SISTER === true) {
    recap.append(createElement('p', 'field-help', 'Votre choix : inspecter chaque cadavre pour découvrir qui vous manipule.'));
  }
  section.append(recap);

  const destiny = createElement('article', 'onboarding-panel');
  destiny.append(createElement('h3', undefined, 'Choisir son destin'));
  destiny.append(createElement(
    'p',
    'field-help',
    'La première nuit s’est jouée en difficulté standard. Ce choix s’applique dès la nuit suivante et engage toute la campagne.',
  ));
  const grid = createElement('div', 'difficulty-grid');
  for (const [id, profile] of Object.entries(DIFFICULTY_PROFILES)) {
    const card = createElement('button', `difficulty-card${dungeon.difficulty === id ? ' is-selected' : ''}`);
    card.type = 'button';
    card.append(
      createElement('small', undefined, id === dungeon.difficulty ? 'Sélection en cours' : 'Disponible'),
      createElement('h4', undefined, profile.title),
      createElement('p', undefined, profile.copy),
    );
    card.addEventListener('click', () => onChooseDifficulty?.({ difficulty: id }));
    grid.append(card);
  }
  destiny.append(grid);
  section.append(destiny);
  return section;
}

export function createStarterView({ createActionButton, ROOM_ACTION_HANDLERS, onOnboardingAction }) {
  const draft = {name:null, signature:null};
  function renderStarterSetup(floors, hero, onboardingStage = 'identity', dungeon = null) {
    const section = createElement('section', 'game-section starter-setup');
    if (onboardingStage === 'main-menu') {
      section.append(createHeading('Royaume Déchu', 'Chronique du Sang, de la Cendre et du Vide'));
      section.append(createElement(
        'p',
        'setup-instructions',
        'La Brèche-Sèche n’est plus qu’un champ de cendres. Reconstruisez l’héritier de la Maison des Marches, éveillez la Cicatrice de Sang et défendez ce qui reste du foyer.',
      ));
      const begin = createElement('button', 'primary-button', 'Commencer l’aventure');
      begin.type = 'button';
      begin.addEventListener('click', () => onOnboardingAction?.('begin-onboarding'));
      section.append(begin);
      return section;
    }
    if (onboardingStage === 'awakening') {
      section.append(createHeading('Le réveil des cendres', 'Royaume Déchu · Prologue'));
      const awakening = createElement('article', 'onboarding-panel awakening-panel');
      for (const paragraph of [
        'Quinze ans ont passé depuis la Purge des Marches. Vous rouvrez les yeux dans les ruines de la Brèche-Sèche, reconstruit en secret après la Nuit du Siphonnage.',
        'Votre corps est relié au Nexus. Au centre de votre être, la Cicatrice de Sang creuse un vide spirituel — un défaut devenu pouvoir : il n’attend que ses premières essences.',
        'Kael, servante et gardienne de la Maison, veille sur votre réveil. « Respirez doucement, Seigneur. Le foyer tient encore — et la nuit, elle, ne pardonne pas. »',
      ]) {
        awakening.append(createElement('p', undefined, paragraph));
      }
      section.append(awakening);
      const next = createElement('button', 'primary-button', 'Reconstruire votre identité');
      next.type = 'button';
      next.addEventListener('click', () => onOnboardingAction?.('continue-onboarding'));
      section.append(next);
      return section;
    }
    const onboardingHeadings = {
      identity: ['Reconstruire son identité', 'Royaume Déchu'],
      origin: ['Les fragments d’une existence', 'Royaume Déchu · Classes et origines'],
      'first-awakening': ['Le Premier Éveil', 'Royaume Déchu · Signature de la Cicatrice'],
      'last-faithful': ['Les derniers fidèles', 'Préparation du domaine'],
      'first-night': ['La première nuit', 'Défenses et raid'],
    };
    const [onboardingTitle, onboardingSubtitle] = onboardingHeadings[onboardingStage] ?? onboardingHeadings.identity;
    section.append(createHeading(onboardingTitle, onboardingSubtitle));
    if (onboardingStage === 'identity') {
      section.append(createElement(
        'p',
        'setup-instructions',
        'Choisissez votre nom, votre portrait et votre apparence. La classe et le Premier Éveil sont deux slides distinctes avant la préparation du donjon.',
      ));
      const identity = createElement('section', 'hero-setup-card');
      identity.append(
        createElement('h3', undefined, 'Votre identité'),
        createElement('p', 'field-help', 'Vous êtes l’héritier de la Maison des Marches et un Architecte d’Âme. Le nom et le portrait n’accordent aucun bonus : ils définissent la personne que le monde rencontrera.'),
      );
      const nameLabel = createElement('label', 'field-label', 'Nom');
      const nameInput = createElement('input', 'text-input');
      nameInput.id = 'hero-name';
      nameInput.maxLength = 24;
      nameInput.value = draft.name ?? hero.name;
      nameInput.required = true;
      nameInput.oninput = () => { draft.name = nameInput.value; };
      nameLabel.append(nameInput);
      identity.append(nameLabel);
      for (const [id, label, values] of [
        ['hair', 'Coiffure', ['white', 'black', 'silver', 'auburn']],
        ['eyes', 'Yeux', ['violet', 'gold', 'gray', 'crimson']],
        ['complexion', 'Teint', ['pale', 'warm', 'ashen', 'deep']],
        ['style', 'Apparence vestimentaire', ['marches', 'ritual', 'traveler', 'noble']],
      ]) {
        const labelNode = createElement('label', 'field-label', label);
        const select = createElement('select', 'text-input');
        select.id = `hero-${id}`;
        for (const value of values) select.append(new globalThis.Option(value, value));
        labelNode.append(select);
        identity.append(labelNode);
      }
      const scar = createElement('label', 'field-label', 'Cicatrice visible');
      const scarInput = createElement('input');
      scarInput.type = 'checkbox';
      scarInput.id = 'hero-scar';
      scarInput.checked = true;
      scar.append(scarInput, createElement('span', undefined, ' Montrer la Cicatrice de Sang'));
      identity.append(scar);
      const portraitLabel = createElement('label', 'field-label', 'Portrait');
      const portraitSelect = createElement('select', 'text-input');
      portraitSelect.id = 'hero-portrait';
      const portraitGrid = createElement('div', 'portrait-grid');
      for (const portrait of hero.portraits ?? []) {
        const option = new globalThis.Option(portrait.title, portrait.id);
        option.selected = portrait.selected;
        portraitSelect.append(option);
        const card = createElement('button', `portrait-option${portrait.selected ? ' is-selected' : ''}`);
        card.type = 'button';
        const image = createElement('img');
        image.src = portrait.url;
        image.alt = portrait.title;
        card.append(image, createElement('span', undefined, portrait.title));
        card.addEventListener('click', () => {
          portraitSelect.value = portrait.id;
          for (const sibling of portraitGrid.children) sibling.classList.remove('is-selected');
          card.classList.add('is-selected');
        });
        portraitGrid.append(card);
      }
      portraitLabel.append(portraitSelect);
      identity.append(portraitLabel, portraitGrid);
      const next = createElement('button', 'primary-button', 'Suivant : choisir votre origine');
      next.type = 'button';
      next.addEventListener('click', () => onOnboardingAction?.('commit-character'));
      identity.append(next);
      section.append(identity);
      return section;
    }
    if (onboardingStage === 'origin') {
      section.append(createElement('p', 'setup-instructions', 'Les origines sont les classes de personnages. Chaque classe appartient à une voie fondamentale : Essence, Esprit ou Transfuge. Explorez-les toutes : la Cicatrice permettra plus tard d’en assimiler d’autres.'));
      const origin = createElement('select', 'text-input');
      origin.id = 'hero-origin';
      origin.hidden = true;
      const layout = createElement('div', 'origin-explorer');
      const cards = createElement('nav', 'origin-list');
      cards.setAttribute('aria-label', 'Classes de personnage');
      const detail = createElement('div', 'origin-detail');
      const axisByPathId = { ...ORIGIN_AXIS_BY_PATH };

      function showOrigin(pathId) {
        const path = hero.soul.paths.find((item) => item.id === pathId);
        if (path === undefined) return;
        origin.value = path.id;
        for (const card of cards.children) card.classList.toggle('is-selected', card.dataset.originId === path.id);
        const axis = axisByPathId[path.id] ?? 'ESE';
        detail.replaceChildren();
        const header = createElement('header', 'origin-detail-header');
        const classImage = createElement('img', 'rpg-class-image');
        classImage.src = PATH_IMAGES[path.id] ?? '/images/misc/unknown.webp';
        classImage.alt = path.title;
        classImage.loading = 'lazy';
        header.append(classImage);
        header.append(
          createElement('small', undefined, `${ORIGIN_AXIS_LABELS[axis] ?? 'Voie fondamentale'} · Voie fondamentale`),
          createElement('h3', undefined, path.title),
          createElement('p', 'field-help', path.origin),
        );
        detail.append(header);
        detail.append(createElement('p', 'origin-focus', ORIGIN_PROFILES[path.id]?.focus ?? ''));
        detail.append(createElement('p', 'origin-axis-intro', ORIGIN_AXIS_INTROS[axis] ?? ''));

        const meta = createElement('div', 'origin-signature-list');
        meta.append(createElement('span', 'origin-signature', `Charge de base · ${path.load}/40`));
        for (const branch of path.branches.split(', ')) {
          meta.append(createElement('span', 'origin-signature', `Spécialisation · ${branch}`));
        }
        detail.append(meta);

        const signatureBlock = createElement('section', 'origin-detail-section');
        signatureBlock.append(createElement('h4', undefined, 'Signatures initiales'));
        for (const signature of hero.soul.signatures.filter((item) => item.id.startsWith(`${path.id}.`))) {
          const row = createElement('div', 'origin-power');
          row.append(
            createElement('strong', undefined, `${signature.essence} — ${signature.title}`),
          );
          signatureBlock.append(row);
        }
        detail.append(signatureBlock);

        const statsBlock = createElement('section', 'origin-detail-section');
        statsBlock.append(createElement('h4', undefined, 'Statistiques de votre personnage'));
        statsBlock.append(renderStatSummary(hero));
        const affinities = hero.affinities ?? [];
        if (affinities.length > 0) {
          statsBlock.append(createElement('p', 'field-help', `Affinités · ${affinities.map((item) => `${ORIGIN_AXIS_LABELS[item.id] ?? item.id} ${item.value}`).join(' · ')}`));
        }
        detail.append(statsBlock);

        const powerBlock = createElement('section', 'origin-detail-section');
        powerBlock.append(createElement('h4', undefined, 'Bonus et pouvoirs de départ'));
        const starterPowers = hero.soul.powers.filter((item) => item.rank === 'I' && item.id.startsWith(`${path.id}.`));
        if (starterPowers.length === 0) {
          powerBlock.append(createElement('p', 'field-help', 'Les pouvoirs de cette voie se découvrent en jeu, dès le Premier Éveil.'));
        }
        for (const power of starterPowers) {
          const row = createElement('div', 'origin-power');
          row.append(createElement('strong', undefined, power.title), createElement('p', undefined, power.effect));
          powerBlock.append(row);
        }
        detail.append(powerBlock);

        const choose = createElement('button', 'primary-button', 'Choisir cette origine');
        choose.type = 'button';
        choose.addEventListener('click', () => onOnboardingAction?.('commit-origin'));
        detail.append(choose);
      }

      for (const path of hero.soul.paths) {
        origin.append(new globalThis.Option(path.title, path.id));
        const card = createElement('button', `origin-card${path.id === hero.originId ? ' is-selected' : ''}`);
        card.type = 'button';
        card.dataset.originId = path.id;
        const axis = ORIGIN_AXIS_LABELS[axisByPathId[path.id]] ?? 'Voie fondamentale';
        const classImage = createElement('img', 'origin-card-image');
        classImage.src = PATH_IMAGES[path.id] ?? '/images/misc/unknown.webp';
        classImage.alt = path.title;
        classImage.loading = 'lazy';
        card.append(
          classImage,
          createElement('small', undefined, axis),
          createElement('h3', undefined, path.title),
          createElement('p', undefined, path.branches),
        );
        card.addEventListener('click', () => showOrigin(path.id));
        cards.append(card);
      }
      layout.append(cards, detail);
      section.append(origin, layout, renderSinClasses(hero));
      showOrigin(hero.originId ?? hero.soul.paths[0]?.id ?? '');
      return section;
    }
    if (onboardingStage === 'first-awakening') {
      section.append(createElement('p', 'setup-instructions', 'La Cicatrice est ouverte. Choisissez une voie et une signature : ce choix utilise le catalogue réel de l’Âme et ne peut pas être éveillé deux fois.'));
      const awakening = awakeningFields(hero, draft.signature, hero.originId ?? null);
      awakening.panel.addEventListener('change', () => { draft.signature = awakening.signature.value; });
      awakening.panel.id = 'first-awakening-panel';
      section.append(awakening.panel);
      const next = createElement('button', 'primary-button', 'Suivant : les derniers fidèles');
      next.type = 'button';
      next.onclick = () => onOnboardingAction?.('commit-awakening');
      section.append(next);
      return section;
    }
    if (onboardingStage === 'last-faithful') {
      section.append(createHeading('Les derniers fidèles', 'Royaume Déchu · La Brèche-Sèche'));
      section.append(createElement(
        'p',
        'setup-instructions',
        'Kael vous présente ceux qui ont survécu à la chute de la Maison. Ils tiennent le foyer — à vous de le faire vivre.',
      ));
      const survivors = createElement('div', 'survivor-grid');
      for (const [name, role, copy] of FIRST_SURVIVORS) {
        const card = createElement('article', 'survivor-card');
        card.append(createElement('h3', undefined, name), createElement('small', undefined, role), createElement('p', undefined, copy));
        survivors.append(card);
      }
      section.append(survivors);

      const state = createElement('article', 'onboarding-panel');
      state.append(createElement('h3', undefined, 'État du domaine'));
      const metrics = createElement('div', 'origin-signature-list');
      const builtFloors = (floors ?? []).filter((floor) => floor.built !== false).length;
      for (const [label, value] of [
        ['Jour', String(dungeon?.day ?? 1)],
        ['Or', dungeon?.gold !== undefined ? String(dungeon.gold) : '—'],
        ['Matériaux', dungeon?.materials !== undefined ? `${dungeon.materials}/${dungeon.materialsCap}` : '—'],
        ['Paliers construits', String(builtFloors)],
        ['Menace', String(dungeon?.threat ?? 0)],
      ]) {
        metrics.append(createElement('span', 'origin-signature', `${label} · ${value}`));
      }
      state.append(metrics);
      state.append(createElement(
        'p',
        'field-help',
        'Chaque salle a un coût d’entretien réglé à la fin de la journée. Consultez toujours le bilan prévisionnel avant de clore la journée.',
      ));
      section.append(state);

      const next = createElement('button', 'primary-button', 'Préparer la première nuit');
      next.type = 'button';
      next.onclick = () => onOnboardingAction?.('continue-onboarding');
      section.append(next);
      return section;
    }
    if (onboardingStage !== 'first-night') return section;
    section.append(createElement(
      'p',
      'setup-instructions',
      'Choisissez une créature et un piège pour vos deux premiers étages. Vos premières défenses sont gratuites.',
    ));

    const choicesById = new Map();
    const selectedByKind = new Map();
    for (const room of floors) {
      if (room.built === false) {
        continue;
      }
      for (const occupant of room.occupants ?? []) {
        if (occupant.kind === 'monster' || occupant.kind === 'trap') {
          selectedByKind.set(occupant.kind, { room, occupant });
        }
      }
      for (const action of room.actions) {
        if (
          (action.id !== 'place-monster' && action.id !== 'place-trap') ||
          typeof action.payload?.occupantId !== 'string' ||
          typeof action.payload.image !== 'string'
        ) {
          continue;
        }
        const key = `${action.id}:${action.payload.occupantId}`;
        let choice = choicesById.get(key);
        if (choice === undefined) {
          choice = { action, targets: [] };
          choicesById.set(key, choice);
        }
        choice.targets.push({ room, action });
      }
    }

    for (const [actionId, title] of [
      ['place-monster', 'Créatures'],
      ['place-trap', 'Pièges'],
    ]) {
      const kind = actionId === 'place-monster' ? 'monster' : 'trap';
      const choices = [...choicesById.values()].filter((choice) => choice.action.id === actionId);
      const group = createElement('section', 'setup-choice-section');
      group.append(createElement('h3', 'setup-choice-title', title));
      const grid = createElement('div', 'setup-choice-grid');
      const selected = selectedByKind.get(kind);
      if (selected !== undefined) {
        const card = createElement('article', 'setup-choice-card setup-choice-selected');
        card.append(createArtwork(
          selected.occupant.image,
          selected.occupant.label,
          'setup-choice-image',
          kind === 'trap' ? '/images/icons/trap_icon.webp' : '/images/icons/creature_icon.webp',
        ));
        card.append(createElement('h4', 'setup-choice-selected-title', selected.occupant.label));
        card.append(createElement(
          'p',
          'setup-choice-assignment',
          `Affecté à ${selected.room.title}`,
        ));
        const removeAction = selected.room.actions.find((action) => action.id === 'remove-occupant');
        if (removeAction !== undefined) {
          card.append(createActionButton(
            removeAction,
            () => ROOM_ACTION_HANDLERS[removeAction.id](selected.room.id, removeAction),
            'action-button',
          ));
        }
        grid.append(card);
      } else {
        for (const choice of choices) {
          const card = createElement('article', 'setup-choice-card');
          const name = choice.action.label.replace(/^(?:Free|Libre)\s*[·-]\s*/, '');
          const imageFallback = actionId === 'place-trap'
            ? '/images/icons/trap_icon.webp'
            : '/images/icons/creature_icon.webp';
          card.append(createArtwork(choice.action.payload.image, name, 'setup-choice-image', imageFallback));
          card.append(createElement('h4', undefined, name));
          const targets = createElement('div', 'setup-choice-targets');
          for (const target of choice.targets) {
            const label = choice.targets.length === 1 ? 'Libre' : `Libre · ${target.room.title}`;
            targets.append(createActionButton(
              { ...target.action, label },
              () => ROOM_ACTION_HANDLERS[target.action.id](target.room.id, target.action),
              'primary-button',
            ));
          }
          card.append(targets);
          grid.append(card);
        }
      }
      if (selected === undefined && choices.length === 0) {
        grid.append(createElement('p', 'setup-choice-empty', `Aucun élément de type « ${title.toLowerCase()} » n’est disponible.`));
      }
      group.append(grid);
      section.append(group);
    }
    if (selectedByKind.has('monster') && selectedByKind.has('trap')) {
      section.append(createElement(
        'p',
        'setup-ready',
        'Votre créature et votre piège sont prêts. Choisissez une difficulté et commencez la partie.',
      ));
    }
    if (selectedByKind.has('monster') && selectedByKind.has('trap')) {
      const start = createElement('button', 'primary-button setup-start-button', 'Commencer la partie');
      start.type = 'button';
      start.addEventListener('click', () => onOnboardingAction?.('start-game'));
      section.append(start);
    }
    return section;
  }

  return { renderStarterSetup };
}
