const STORAGE_KEY = 'game-reprise:narrative';

const BEATS = [
  {
    id: 'prologue-awakening',
    speaker: 'Kael',
    title: "L'Éveil dans la Cendre",
    lines: [
      '« Respirez doucement, Seigneur. Le rituel vous a arraché aux cendres, mais votre corps est lié au Nexus.',
      "Quinze ans ont passé depuis la Purge des Marches… Malakor croit notre lignée éteinte. Il doit continuer de le croire. »",
    ],
    matches: (context) => context.view === 'starter-setup',
  },
  {
    id: 'prologue-soul',
    speaker: 'Kael',
    title: "L'Architecture de l'Âme",
    lines: [
      '« La Nuit du Siphonnage a laissé un vide en vous — la Cicatrice de Sang.',
      'Choisissez votre nom, puis la forme à donner à ce qui reste de votre essence. Warden, Arcanist ou Tactician : chaque classe porte son propre passif. »',
    ],
    matches: (context) =>
      context.view === 'starter-setup' && isSeen(context, 'prologue-awakening'),
  },
  {
    id: 'prologue-defense',
    speaker: 'Vaelen',
    title: 'Première ligne de défense',
    lines: [
      '« Des charognards de Kuro-Eden rôdent déjà autour du brouillage.',
      "Placez un piège au premier palier et postez une créature au second. Sans ça, nous ne passerons pas la nuit. »",
    ],
    matches: (context) =>
      context.view === 'starter-setup' && isSeen(context, 'prologue-soul'),
  },
  {
    id: 'day-bastion',
    speaker: 'Kael',
    title: 'Le Bastion en Ruine',
    lines: [
      "« Voici l'état de La Brèche-Sèche. Nos réserves d'or sont maigres, mais le Nexus canalise assez de Mana et d'Énergie pour soutenir vos sorts.",
      "Surveillez la jauge de Menace : si elle grimpe trop vite, les radars d'Ouroboros perceront notre brouillage. »",
    ],
    matches: (context) => context.setupComplete && context.day === 1 && context.view === 'main-menu',
  },
  {
    id: 'day-upkeep',
    speaker: 'Vaelen',
    title: 'Bilan prévisionnel',
    lines: [
      "« Chaque salle a un coût d'entretien. Consultez toujours le bilan prévisionnel avant de clore la journée, ou vous vous réveillerez les coffres vides.",
      'Nos défenses sont en place. Terminez la journée quand vous êtes prêt. »',
    ],
    matches: (context) =>
      context.setupComplete &&
      context.day === 1 &&
      context.view === 'main-menu' &&
      isSeen(context, 'day-bastion'),
  },
  {
    id: 'raid-trap',
    speaker: 'Vaelen',
    title: "L'Intrusion nocturne",
    lines: [
      "« Il a mordu à l'hameçon ! Votre piège d'entrée se déclenche avant même qu'il ne puisse dégainer.",
      'Le statut infligé s\u2019affiche sous son portrait, avec sa durée en ticks. Quand le couloir s\u2019ouvre, faites-le descendre. »',
    ],
    matches: (context) => context.view === 'raid' && context.trapEncounter !== null,
  },
  {
    id: 'raid-battle',
    speaker: 'Kael',
    title: 'La Cicatrice de Sang',
    lines: [
      '« Regardez votre projection dans le Nexus, Seigneur. Vous n\u2019avez pas de points de vie : tant que nos défenses tiennent, l\u2019ennemi ne peut pas vous atteindre.',
      'Et votre esprit frappe toujours en premier. Lancez un sort, ou ordonnez à un allié d\u2019agir. »',
    ],
    matches: (context) => context.view === 'raid' && context.battle !== null,
  },
  {
    id: 'raid-capture',
    speaker: 'Frère Sylas',
    title: 'Les Murmures du Neuvième',
    lines: [
      '« La raider est à nous. Embrassée, elle repartira avec notre poison dans le sang ; asservie, elle servira dans ces murs.',
      'Chaque capture nourrit la légende de La Brèche-Sèche — et attire des proies plus riches. »',
    ],
    matches: (context) => context.capturePending !== null,
  },
];

function isSeen(context, beatId) {
  return context.seen[beatId] === true;
}

function loadProgress() {
  try {
    const raw = globalThis.localStorage?.getItem(STORAGE_KEY);
    if (raw === null || raw === undefined) {
      return { seen: {}, skipped: false };
    }
    const parsed = JSON.parse(raw);
    return {
      seen: typeof parsed?.seen === 'object' && parsed.seen !== null ? parsed.seen : {},
      skipped: parsed?.skipped === true,
    };
  } catch {
    return { seen: {}, skipped: false };
  }
}

function saveProgress(progress) {
  try {
    globalThis.localStorage?.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {
    /* storage unavailable: the overlay will simply replay */
  }
}

export function createNarrativeOverlay({ createElement }) {
  const progress = loadProgress();
  let visibleBeat = null;

  const overlay = createElement('div', 'narrative-overlay');
  overlay.hidden = true;
  const panel = createElement('aside', 'narrative-panel');
  const speakerTag = createElement('p', 'narrative-speaker');
  const title = createElement('h4', 'narrative-title');
  const body = createElement('div', 'narrative-body');
  const actions = createElement('div', 'narrative-actions');
  const continueButton = createElement('button', 'button narrative-continue', 'Compris');
  const skipButton = createElement('button', 'button button-ghost narrative-skip', 'Passer le tutoriel');
  actions.append(continueButton, skipButton);
  panel.append(speakerTag, title, body, actions);
  overlay.append(panel);

  function markSeen(beatId) {
    progress.seen[beatId] = true;
    saveProgress(progress);
  }

  function hide() {
    visibleBeat = null;
    overlay.hidden = true;
  }

  function show(beat) {
    visibleBeat = beat;
    speakerTag.textContent = beat.speaker;
    title.textContent = beat.title;
    body.replaceChildren(
      ...beat.lines.map((line) => createElement('p', 'narrative-line', line)),
    );
    overlay.hidden = false;
  }

  continueButton.addEventListener('click', () => {
    if (visibleBeat !== null) {
      markSeen(visibleBeat.id);
    }
    hide();
  });

  skipButton.addEventListener('click', () => {
    progress.skipped = true;
    for (const beat of BEATS) {
      progress.seen[beat.id] = true;
    }
    saveProgress(progress);
    hide();
  });

  function update(context) {
    if (progress.skipped || visibleBeat !== null) {
      return;
    }
    const beat = BEATS.find(
      (candidate) => !isSeen(progress, candidate.id) && candidate.matches({ ...context, seen: progress.seen }),
    );
    if (beat !== undefined) {
      show(beat);
    }
  }

  return { root: overlay, update };
/**
 * NarrativeOverlay — non-blocking story overlay (*Royaume Déchu* prologue).
 *
 * Rendered on top of every screen while the backend exposes a
 * `dungeon.narrative` step. The overlay never blocks the underlying
 * `GameView`: raid actions remain reachable, and the "Passer le tutoriel"
 * button is always available (skip = valid game state, see US 6.1).
 */

export function createNarrativeOverlay({ createElement }) {
  function renderNarrativeOverlay(narrative, { onContinue, onChoice, onSkip }) {
    const overlay = createElement('div', 'narrative-overlay');
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-label', `Narration — ${narrative.speaker}`);

    const card = createElement('article', 'narrative-card');
    card.append(createElement('p', 'narrative-speaker', narrative.speaker));
    card.append(createElement('p', 'narrative-text', narrative.text));

    const actions = createElement('div', 'narrative-actions');
    if (Array.isArray(narrative.choices) && narrative.choices.length > 0) {
      for (const choice of narrative.choices) {
        const button = createElement('button', 'narrative-choice', choice.label);
        button.type = 'button';
        button.addEventListener('click', () => onChoice(choice.id));
        actions.append(button);
      }
    } else {
      const button = createElement('button', 'narrative-continue', 'Continuer');
      button.type = 'button';
      button.addEventListener('click', () => onContinue());
      actions.append(button);
    }

    const skip = createElement('button', 'narrative-skip', 'Passer le tutoriel');
    skip.type = 'button';
    skip.addEventListener('click', () => onSkip());
    actions.append(skip);

    card.append(actions);
    overlay.append(card);
    return overlay;
  }

  return { renderNarrativeOverlay };
}
