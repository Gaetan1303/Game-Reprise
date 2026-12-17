import { createSpiritualWound } from '../ui/spiritual-wound.js';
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
  } else if (dungeon.storyFlags?.FLAG_INVESTIGATE_SOURCE === true) {
    recap.append(createElement('p', 'field-help', 'Votre choix : examiner les cartes pour découvrir qui vous manipule.'));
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
  const draft = {name:null, signature:null, allocations:{}};
  let disposeWound = () => {};
  function disposeStarterView() { disposeWound(); disposeWound = () => {}; }
  function renderStarterSetup(floors, hero, onboardingStage = 'identity', dungeon) {
    const section = createElement('section', 'game-section starter-setup');
    if (onboardingStage === 'identity') onboardingStage = 'origin';
    if (onboardingStage === 'main-menu') {
      section.append(createHeading('Royaume Déchu', 'Chronique du Sang, de la Cendre et du Vide'));
      section.append(createElement(
        'p',
        'setup-instructions',
        'Un royaume en cendres. Une histoire oubliée. Il reste un avenir à construire.',
      ));
      const begin = createElement('button', 'primary-button', 'Commencer l’aventure');
      begin.type = 'button';
      begin.addEventListener('click', () => onOnboardingAction?.('begin-onboarding'));
      section.append(begin);
      return section;
    }
    if (['intro', 'reconstruction'].includes(onboardingStage) || (onboardingStage === 'awakening' && dungeon?.narrative)) return section;
    if (onboardingStage === 'identity') {
      section.append(createHeading('Reconstruire son identité', 'Royaume Déchu'));
      const form = createElement('section', 'onboarding-panel');
      const name = createElement('input', 'text-input');
      name.id = 'hero-name'; name.maxLength = 24; name.placeholder = 'Nom'; name.setAttribute('aria-label', 'Nom');
      name.value = hero.name === 'Inconnu' ? '' : hero.name;
      form.append(name);
      const portrait = createElement('select', 'text-input'); portrait.id = 'hero-portrait'; portrait.setAttribute('aria-label', 'Portrait');
      portrait.append(createElement('option', undefined, 'Portrait facultatif')); portrait.firstChild.value = '';
      const preview = createElement('img', 'hero-portrait-preview'); preview.alt = 'Portrait choisi'; preview.hidden = true;
      for (const item of hero.portraits ?? []) { const option = createElement('option', undefined, item.title); option.value = item.id; portrait.append(option); }
      portrait.addEventListener('change', () => { const selected = hero.portraits?.find(item => item.id === portrait.value); preview.hidden = !selected; if (selected) preview.src = selected.url; });
      if (hero.portrait?.id) portrait.value = hero.portrait.id;
      if (hero.portrait?.url) { preview.src = hero.portrait.url; preview.hidden = false; }
      form.append(portrait, preview);
      const uploadLabel = createElement('label', 'field-label', 'Importer un portrait');
      const upload = createElement('input', 'text-input'); upload.type = 'file'; upload.id = 'hero-portrait-file'; upload.accept = 'image/png,image/jpeg,image/webp';
      const uploadStatus = createElement('span', 'field-help', 'PNG, JPEG, WebP - 750 Ko maximum');
      uploadLabel.append(upload, uploadStatus);
      upload.addEventListener('change', () => {
        delete upload.dataset.dataUrl;
        const file = upload.files?.[0];
        if (!file) return;
        if (file.size > 750 * 1024 || !['image/png','image/jpeg','image/webp'].includes(file.type)) { upload.value=''; uploadStatus.textContent='Format ou taille invalide.'; return; }
        const reader = new globalThis.FileReader();
        reader.addEventListener('load', () => {
          if (typeof reader.result !== 'string') return;
          upload.dataset.dataUrl=reader.result; portrait.value=''; preview.src=reader.result; preview.hidden=false; uploadStatus.textContent='Portrait choisi.';
        });
        reader.readAsDataURL(file);
      });
      portrait.addEventListener('change', () => { upload.value=''; delete upload.dataset.dataUrl; });
      form.append(uploadLabel);
      const next = createElement('button', 'primary-button', 'Valider cette identité'); next.type = 'button'; next.addEventListener('click', () => onOnboardingAction?.('commit-character'));
      form.append(next); section.append(form); return section;
    }
    if (onboardingStage === 'awakening') {
      section.append(createHeading('Le réveil des cendres', 'Royaume Déchu · Prologue'));
      const awakening = createElement('article', 'onboarding-panel awakening-panel');
      for (const paragraph of [
        'Quinze ans ont passé depuis la Purge des Marches. Vous rouvrez les yeux dans les ruines de la Brèche-Sèche, reconstruit en secret après la Nuit du Siphonnage.',
        'Votre corps est relié au Nexus. Au centre de votre être, la Cicatrice de Sang creuse un vide spirituel — un défaut devenu pouvoir : il n’attend que ses premières essences.',        'Le Nexus vous arrache aux cendres et relie votre corps à sa puissance. Vous devrez rebâtir votre domaine et tenir jusqu’à l’aube.',
      ]) {
        awakening.append(createElement('p', undefined, paragraph));
      }
      section.append(awakening);
      const next = createElement('button', 'primary-button', 'Reconstruire votre identité');
      next.type = 'button';
      next.addEventListener('click', () => onOnboardingAction?.('continue-onboarding'));
      section.append(next);
      if (!dungeon?.storyFlags?.PROLOGUE_V04) {
        const previous = createElement('button', 'action-button', 'Précédent');
        previous.type = 'button';
        previous.addEventListener('click', () => onOnboardingAction?.('back-onboarding'));
        section.append(previous);
      }
      return section;
    }
    const onboardingHeadings = {
      origin: ['Les fragments d’une existence', 'Royaume Déchu · Classes et origines'],
      'first-awakening': ['Le Premier Éveil', 'Royaume Déchu · Signature de la Cicatrice'],      'first-night': ['La première nuit', 'Défenses et raid'],
    };
    const [onboardingTitle, onboardingSubtitle] = onboardingHeadings[onboardingStage] ?? onboardingHeadings.origin;
    section.append(createHeading(onboardingTitle, onboardingSubtitle));
    if (onboardingStage === 'origin') {
      section.append(createElement('p', 'setup-instructions', 'Les origines sont les classes de personnages. Chaque classe appartient à une voie fondamentale : Essence, Esprit ou Transfuge. Explorez-les toutes : la Cicatrice permettra plus tard d’en assimiler d’autres.'));
      const identity = createElement('label', 'field-label', 'Nom du personnage');
      const name = createElement('input', 'text-input');
      name.id = 'hero-name'; name.maxLength = 24; name.placeholder = 'Nom'; name.setAttribute('aria-label', 'Nom du personnage');
      name.value = hero.name === 'Inconnu' ? '' : hero.name;
      identity.append(name);
      section.append(identity);
      const origin = createElement('select', 'text-input');
      origin.id = 'hero-origin';
      origin.hidden = true;
      const layout = createElement('div', 'origin-explorer');
      const cards = createElement('nav', 'origin-list');
      cards.setAttribute('aria-label', 'Classes de personnage');
      const heritageColumn = createElement('section', 'origin-column origin-heritage-column');
      heritageColumn.append(createElement('h3', undefined, 'Héritage'));
      const statColumn = createElement('section', 'origin-column origin-stat-column');
      statColumn.append(createElement('h3', undefined, 'Statistiques'));
      const detail = createElement('div', 'origin-detail');
      detail.prepend(createElement('h3', 'origin-column-title', 'Fiche de personnage'));
      const axisByPathId = { ...ORIGIN_AXIS_BY_PATH };

      function showOrigin(pathId) {
        const path = hero.soul.paths.find((item) => item.id === pathId);
        if (path === undefined) return;
        origin.value = path.id;
        for (const card of cards.children) card.classList.toggle('is-selected', card.dataset.originId === path.id);
        const axis = axisByPathId[path.id] ?? 'ESE';
        detail.replaceChildren(createElement('h3', 'origin-column-title', 'Fiche de personnage'));
        const header = createElement('header', 'origin-detail-header');
        const classImage = createElement('img', 'rpg-class-image');
        classImage.src = path.artwork ?? '/images/misc/unknown.webp';
        classImage.alt = path.title;
        classImage.loading = 'lazy';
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

        const statsBlock = createElement('section', 'origin-detail-section');
        statsBlock.append(createElement('h4', undefined, 'Statistiques de votre personnage'));
        const allocation = draft.allocations[path.id] ?? { ...path.recommendedAllocation };
        draft.allocations[path.id] = allocation;
        const remaining = createElement('p', 'field-help');
        const statGrid = createElement('div', 'creation-stat-grid');
        const inputs = [];
        function refreshStats() {
          const spent = Object.values(allocation).reduce((sum, value) => sum + value, 0);
          remaining.textContent = `${10 - spent} / 10 points disponibles · bonus de voie +5`;
          for (const [id, value] of inputs) value.textContent = String(8 + allocation[id] + (path.bonus?.stats?.[id] ?? 0));
        }
        for (const stat of hero.stats ?? []) {
          const row = createElement('label', 'creation-stat-row');
          const input = createElement('input');
          input.type = 'number'; input.min = '0'; input.max = '10'; input.step = '1';
          input.dataset.creationStat = stat.id;
          input.value = String(allocation[stat.id] ?? 0);
          const value = createElement('strong');
          const updateAllocation = () => {
            const next = Number(input.value);
            const spent = Object.values(allocation).reduce((sum, amount) => sum + amount, 0) - allocation[stat.id] + next;
            if (!Number.isInteger(next) || next < 0 || next > 10 || spent > 10) input.value = String(allocation[stat.id]);
            else allocation[stat.id] = next;
            input.value = String(allocation[stat.id]);
            refreshStats();
          };
          input.addEventListener('input', updateAllocation);
          input.addEventListener('change', updateAllocation);
          const label = createElement('span', undefined, STAT_LABELS_FR[stat.id] ?? stat.label);
          label.title = STAT_DESCRIPTIONS_FR[stat.id] ?? stat.description ?? '';
          row.append(label, input, value);
          statGrid.append(row);
          inputs.push([stat.id, value]);
        }
        statsBlock.append(remaining, statGrid);
        refreshStats();
        const affinities = hero.affinities ?? [];
        if (affinities.length > 0) {
          statsBlock.append(createElement('p', 'field-help', `Affinités · ${affinities.map((item) => `${ORIGIN_AXIS_LABELS[item.id] ?? item.id} ${item.value}`).join(' · ')}`));
        }
        statColumn.replaceChildren(createElement('h3', undefined, 'Statistiques'), statsBlock);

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
        statColumn.append(signatureBlock, powerBlock);

        const choose = createElement('button', 'primary-button', 'Choisir cette origine');
        choose.type = 'button';
        choose.addEventListener('click', () => onOnboardingAction?.('commit-origin'));
        const previous = createElement('button', 'action-button', 'Précédent');
        previous.type = 'button';
        previous.addEventListener('click', () => onOnboardingAction?.('back-onboarding'));
        const artActions = createElement('aside', 'origin-art-actions');
        artActions.append(classImage, choose, previous);
        detail.append(artActions);
      }

      for (const path of hero.soul.paths) {
        origin.append(new globalThis.Option(path.title, path.id));
        const card = createElement('button', `origin-card${path.id === hero.originId ? ' is-selected' : ''}`);
        card.type = 'button';
        card.dataset.originId = path.id;
        const axis = ORIGIN_AXIS_LABELS[axisByPathId[path.id]] ?? 'Voie fondamentale';
        const classImage = createElement('img', 'origin-card-image');
        classImage.src = path.icon ?? '/images/misc/unknown.webp';
        classImage.alt = '';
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
      heritageColumn.append(cards);
      layout.append(heritageColumn, detail, statColumn);
      section.append(origin, layout, renderSinClasses(hero));
      showOrigin(hero.originId ?? hero.soul.paths[0]?.id ?? '');
      return section;
    }
    if (onboardingStage === 'first-awakening') {
      section.append(createElement('p', 'setup-instructions', 'La Cicatrice est ouverte. Choisissez une voie et une signature : ce choix utilise le catalogue réel de l’Âme et ne peut pas être éveillé deux fois.'));
      const awakening = awakeningFields(hero, draft.signature, hero.originId ?? null);
      awakening.panel.addEventListener('change', () => { draft.signature = awakening.signature.value; });
      awakening.panel.id = 'first-awakening-panel';
      const layout = createElement('div', 'first-awakening-layout');
      const artwork = createElement('img', 'first-awakening-artwork');
      artwork.src = hero.soul.paths.find(path => path.id === hero.originId)?.artwork ?? '/images/misc/unknown.webp';
      artwork.alt = `${hero.soul.paths.find(path => path.id === hero.originId)?.title ?? 'Héros'} lançant un sort`;
      layout.append(awakening.panel, artwork);
      section.append(layout);
      if (dungeon?.storyFlags?.PROLOGUE_V04) {
        const wound = createSpiritualWound(hero.soul.architecture);
        section.append(wound.panel);
        disposeWound = wound.destroy;
      }
      const next = createElement('button', 'primary-button', dungeon?.storyFlags?.PROLOGUE_V04 ? 'Choisir la difficulté' : 'Préparer la première nuit');
      next.type = 'button';
      next.onclick = () => onOnboardingAction?.('commit-awakening');
      section.append(next);
      const previous = createElement('button', 'action-button', 'Précédent');
      previous.type = 'button';
      previous.addEventListener('click', () => onOnboardingAction?.('back-onboarding'));
      section.append(previous);
      return section;
    }

    const learning = onboardingStage === 'learning';
    if (onboardingStage !== 'first-night' && !learning) return section;
    section.append(createElement(
      'p',
      'setup-instructions',
      learning ? `Or : ${dungeon.gold} | Matériaux : ${dungeon.materials} | Mana : ${dungeon.mana} | Énergie : ${dungeon.energy}` : 'Choisissez vos premières défenses.',
    ));

    if (learning && dungeon.narrative?.stepId === 'T08') {
      const powers = createElement('section', 'onboarding-panel');
      for (const spell of dungeon.tutorialSpells ?? []) {
        powers.append(createElement('p', 'field-help', spell.title + ' - Mana : ' + spell.manaCost + ' | Recharge : ' + spell.cooldownTicks));
      }
      section.append(powers);
    }
    const choicesById = new Map();
    const selectedByKind = new Map();
    for (const room of floors) {
      if (room.built === false) {
        continue;
      }
      for (const occupant of room.occupants ?? []) {
        if (occupant.kind === 'monster' || (occupant.kind === 'trap' && (!learning || occupant.armed))) {
          selectedByKind.set(occupant.kind, { room, occupant });
        }
      }
      for (const action of room.actions) {
        if (
          (action.id !== 'place-monster' && action.id !== 'place-trap' && action.id !== 'arm-trap') ||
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
      ['place-trap', 'Salles de pièges'],
    ]) {
      const kind = actionId === 'place-monster' ? 'monster' : 'trap';
      const choices = [...choicesById.values()].filter((choice) => choice.action.id === actionId || (kind === 'trap' && choice.action.id === 'arm-trap'));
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
        const repairAction = selected.room.actions.find(action => action.id === 'arm-trap');
        if (repairAction) card.append(createActionButton(repairAction, () => ROOM_ACTION_HANDLERS[repairAction.id](selected.room.id, repairAction), 'primary-button'));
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
            const label = learning ? target.action.label : choice.targets.length === 1 ? 'Libre' : `Libre · ${target.room.title}`;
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
        learning ? 'Vos défenses sont prêtes.' : 'Vos défenses sont prêtes. Commencez la partie.',
      ));
    }
    if (selectedByKind.has('monster') && selectedByKind.has('trap') && (!learning || dungeon.narrative?.stepId === 'T10')) {
      const start = createElement('button', 'primary-button setup-start-button', learning ? 'Terminer la journée' : 'Commencer la partie');
      start.type = 'button';
      start.addEventListener('click', () => onOnboardingAction?.(learning ? 'end-day' : 'start-game'));
      section.append(start);
    }
    return section;
  }

  return { renderStarterSetup, disposeStarterView };
}
