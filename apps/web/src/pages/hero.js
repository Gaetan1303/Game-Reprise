import { soulTabs } from '../ui/soul-sheet.js';
import { renderStatGrid } from '../ui/stat-grid.js';
import { renderEquipmentSheet } from '../ui/equipment-card.js';
import { renderProfileTabs } from '../ui/profile-tabs.js';
import { createElement, createArtwork, createHeading } from '../ui/dom.js';
import { DUNGEON_ID } from '../game-api.js';
import { playerPortraitUrl, renderPlayerResources } from '../ui/player-summary.js';

const SIN_LABELS = {
  lust: 'Luxure', gluttony: 'Gourmandise', greed: 'Avarice', pride: 'Orgueil',
  envy: 'Envie', wrath: 'Colère', sloth: 'Paresse',
};

const SIN_BRANCH_LABELS = { trunk: 'Tronc', crown: 'Couronnement' };

function sinRankCost(talent, rank) {
  if (rank === 1) return talent.branchId === 'crown' ? 2 : 1;
  if (rank === 2) return 0;
  return 1;
}

function renderSinSkills(sin, createDungeonAction) {
  const section = createElement('section', 'hero-sin-skills');
  section.append(
    createElement('h2', undefined, 'Talents des sept Péchés'),
    createElement('p', 'muted', 'Achetez les rangs avec vos points de compétence. La Souillure, le niveau et les prérequis restent validés par le moteur.'),
  );
  const catalog = sin?.catalog ?? [];
  const learned = sin?.learned ?? {};
  const grid = createElement('div', 'spellbook-grid');
  for (const sinId of Object.keys(SIN_LABELS)) {
    const talents = catalog.filter((talent) => talent.sinId === sinId);
    if (talents.length === 0) continue;
    const group = createElement('section', 'info-card');
    group.append(createElement('h3', undefined, SIN_LABELS[sinId]));
    for (const talent of talents) {
      const current = learned[talent.id]?.rank ?? 0;
      const nextRank = current + 1;
      const card = createElement('article', 'spell-card skill-card');
      card.append(
        createElement('h4', undefined, talent.title),
        createElement('p', 'skill-meta', `${SIN_BRANCH_LABELS[talent.branchId] ?? talent.branchId} · Palier ${talent.sinTier} · ${talent.kind}`),
        createElement('p', undefined, talent.description),
        createElement('p', 'skill-status', current > 0 ? `Rang ${current}/${talent.maxRank}` : 'Non appris'),
      );
      if (nextRank <= talent.maxRank) {
        const cost = sinRankCost(talent, nextRank);
        card.append(createDungeonAction({
          id: 'sin-learn',
          label: `Apprendre le rang ${nextRank} · ${cost} PG`,
          enabled: talent.blockers.length === 0,
          disabledReason: talent.blockers[0] ?? '',
          payload: { id: talent.id, rank: nextRank },
        }));
      } else {
        card.append(createElement('small', 'muted', 'Rang maximum atteint.'));
      }
      group.append(card);
    }
    grid.append(group);
  }
  section.append(grid);
  return section;
}

export function createHeroView({ createDungeonAction, post, showToast, refresh }) {
  const selection = {};

  function renderSpiritualWound(hero) {
    const wound = createElement('section', 'spiritual-wound');
    const load = hero.soul.load ?? 0;
    const capacity = hero.soul.capacity ?? 0;
    const coherence = hero.soul.coherence ?? 0;
    const loadPercent = Math.min(100, capacity > 0 ? (load / capacity) * 100 : 0);
    wound.innerHTML = `<div class="wound-label"><span class="eyebrow">Blessure spirituelle</span><strong>${load} / ${capacity}</strong></div>
      <svg class="wound-svg" viewBox="0 0 520 150" role="img" aria-label="Blessure spirituelle fragmentée">
        <defs><filter id="spiritual-wound-glow"><feGaussianBlur stdDeviation="4" result="blur"/><feMerge><feMergeNode in="blur"/><feMergeNode in="SourceGraphic"/></feMerge></filter><linearGradient id="spiritual-wound-gradient" x1="0" x2="1"><stop stop-color="#d47a65"/><stop offset=".45" stop-color="#a88bde"/><stop offset="1" stop-color="#71b9c9"/></linearGradient></defs>
        <path class="wound-trace wound-trace-base" d="M18 88 78 54 125 82 182 34 232 74 280 43 327 94 382 52 438 72 502 48"/>
        <path class="wound-trace wound-trace-glow" pathLength="1" d="M18 88 78 54 125 82 182 34 232 74 280 43 327 94 382 52 438 72 502 48"/>
        <g class="wound-fragments"><path d="M78 54 66 25 91 45Z"/><path d="M182 34 172 8 198 30Z"/><path d="M327 94 318 127 342 101Z"/><path d="M438 72 449 105 462 78Z"/></g>
        <circle class="wound-core" cx="280" cy="43" r="7"/><circle class="wound-core wound-core-secondary" cx="125" cy="82" r="4"/>
      </svg>
      <div class="wound-meter" role="progressbar" aria-label="Charge spirituelle" aria-valuenow="${load}" aria-valuemin="0" aria-valuemax="${capacity}"><span style="width:${loadPercent}%"></span></div>
      <div class="wound-meta"><span>Charge utilisée</span><span>${Math.max(0, capacity - load)} libres · Cohérence ${coherence}/100</span></div>`;
    return wound;
  }

  function renderHeroPage(dungeon) {
    const hero = dungeon.hero;
    const section = createElement('section', 'game-section hero-page');
    const profileHeader = createElement('header', 'profile-header');
    const profilePortrait = createElement('img', 'profile-header-portrait');
    profilePortrait.alt = `${hero.name} portrait`;
    const profilePortraitUrl = playerPortraitUrl(hero);
    if (profilePortraitUrl) profilePortrait.src = profilePortraitUrl;
    const profileIdentity = createElement('div', 'profile-header-identity');
    profileIdentity.append(createElement('span', 'eyebrow', `Personnage / ${hero.name}`), createElement('h1', undefined, hero.name), createElement('p', undefined, `${hero.classTitle} · Niveau ${dungeon.level}`), createElement('small', 'muted', 'La blessure est le réceptacle des fragments de ton âme.'));
    profileHeader.append(profilePortrait, profileIdentity, renderSpiritualWound(hero));
    section.append(profileHeader, createElement('div', 'profile-notice', `Cohérence ${hero.soul.coherence}/100 · Charge spirituelle ${hero.soul.load}/${hero.soul.capacity}`));
    const card = createElement('article', 'hero-profile-card');
    const portraitPreview = createElement('img', 'hero-portrait-preview');
    portraitPreview.alt = `${hero.name} portrait`;
    const portraitUrl = playerPortraitUrl(hero);
    if (portraitUrl) {
      portraitPreview.src = portraitUrl;
    } else {
      portraitPreview.hidden = true;
    }

    const nameLabel = createElement('label', 'field-label', 'Hero name');
    const nameInput = createElement('input', 'text-input');
    nameInput.maxLength = 24;
    nameInput.value = hero.name;
    nameInput.required = true;
    nameLabel.append(nameInput);
    card.append(nameLabel);
    let uploadedPortraitDataUrl;
    const portraitLabel = createElement('label', 'field-label', 'Upload portrait');
    const portraitInput = createElement('input', 'text-input');
    portraitInput.type = 'file';
    portraitInput.accept = 'image/png,image/jpeg,image/webp';
    portraitLabel.append(portraitInput);
    portraitLabel.append(createElement('span', 'field-help', 'PNG, JPEG or WebP · maximum 750 KB'));
    portraitInput.addEventListener('change', async () => {
      const file = portraitInput.files?.[0];
      if (file === undefined) {
        return;
      }
      if (
        file.size > 750 * 1024 ||
        !['image/png', 'image/jpeg', 'image/webp'].includes(file.type)
      ) {
        portraitInput.value = '';
        showToast('Choose a PNG, JPEG or WebP image smaller than 750 KB.', 'error');
        return;
      }
      try {
        uploadedPortraitDataUrl = await readFileAsDataUrl(file);
        portraitPreview.src = uploadedPortraitDataUrl;
        portraitPreview.hidden = false;
      } catch (error) {
        portraitInput.value = '';
        showToast(error instanceof Error ? error.message : 'Impossible de lire le portrait.', 'error');
      }
    });
    card.append(portraitLabel);
    const passiveTitle = createElement('h3', undefined, hero.passiveTitle);
    const passiveDescription = createElement('p', 'hero-passive-description', hero.passiveDescription);
    const saveButton = createElement('button', 'primary-button', 'Save Character');
    saveButton.type = 'button';
    saveButton.addEventListener('click', async () => {
      saveButton.disabled = true;
      try {
        await post(`/dungeons/${DUNGEON_ID}/actions/set-hero`, {
          name: nameInput.value,
          ...(uploadedPortraitDataUrl === undefined
            ? {}
            : { portraitDataUrl: uploadedPortraitDataUrl }),
        });
        await refresh();
        showToast('Character updated.');
      } catch (error) {
        showToast(error instanceof Error ? error.message : 'Impossible de mettre à jour le personnage.', 'error');
      } finally {
        saveButton.disabled = false;
      }
    });
    card.append(passiveTitle, passiveDescription, saveButton);


    const progression = createElement('p', 'hero-progression');
    progression.textContent = hero.experienceToNextLevel > 0
      ? `Experience: ${hero.experience} · ${hero.experienceToNextLevel} to next level · ${hero.statPoints} Stat Points · ${hero.skillPoints} Skill Points`
      : `Experience: ${hero.experience} · Maximum level · ${hero.statPoints} Stat Points · ${hero.skillPoints} Skill Points`;


    const statsSection = createElement('section', 'hero-stats');
    statsSection.append(createHeading(
      'Statistics',
      hero.statPoints > 0 ? `${hero.statPoints} points de caractéristiques disponibles` : 'Aucun point de caractéristique disponible',
    ));
    statsSection.append(renderStatGrid(hero.stats, createDungeonAction));
    const derivedSection = createElement('section', 'hero-derived-stats');
    derivedSection.append(createHeading(
      'Statistiques dérivées',
      'Valeurs calculées utilisées par les systèmes de jeu',
    ));
    const derivedGrid = createElement('div', 'raider-stat-grid');
    for (const stat of hero.derivedStats ?? []) {
      const card = createElement('article', 'raider-stat-card');
      card.append(
        createElement('strong', undefined, stat.label),
        createElement('h3', undefined, String(stat.value)),
        createElement('p', 'raider-stat-effects', stat.formula),
        createElement('small', 'muted', `Sources : ${stat.sources.join(', ')}`),
      );
      derivedGrid.append(card);
    }
    derivedSection.append(derivedGrid);

    const skillsSection = createElement('section', 'hero-skills');
    skillsSection.append(createHeading(
      'Skills',
      hero.skillPoints > 0 ? `${hero.skillPoints} points de compétence disponibles` : 'Aucun point de compétence disponible',
    ));
    const skillGrid = createElement('div', 'spellbook-grid');
    for (const tree of ['Gestion','Combat','Exploration']) {
      const branch = createElement('section','info-card');
      branch.append(createElement('h3',undefined,tree));
      for (const skill of hero.skills.filter(item=>item.tree === tree)) {
      const skillCard = createElement('article', 'spell-card skill-card');
      skillCard.append(createArtwork(
        skill.image,
        `${skill.title} icon`,
        'hero-content-icon',
        '/images/icons/spell_icon.webp',
      ));
      skillCard.append(createElement('h3', undefined, skill.title));
      const metaParts = [skill.branchLabel, skill.tierLabel].filter(Boolean);
      if (metaParts.length > 0) {
        skillCard.append(createElement('p', 'skill-meta', metaParts.join(' · ')));
      }
      skillCard.append(createElement('p', undefined, skill.description));
      skillCard.append(createElement(
        'p',
        'skill-status',
        `État : ${skill.status} · Effets : ${Object.entries(skill.currentEffects ?? {}).map(([key, value]) => `${key} ${value}`).join(', ') || 'aucun'}`,
      ));
      skillCard.append(createElement(
        'p',
        'skill-status',
        skill.unlocked
          ? `Rank ${skill.rank}/${skill.maxRank} · ${skill.equipped ? 'Equipped' : 'Not equipped'}`
          : `Locked · ${skill.actions[0]?.disabledReason || `Requires level ${skill.requiredLevel}`}`,
      ));
      const actions = createElement('div', 'skill-actions');
      for (const action of skill.actions) {
        actions.append(createDungeonAction(action));
      }
      skillCard.append(actions);
        branch.append(skillCard);
      }
      skillGrid.append(branch);
    }
    skillsSection.append(skillGrid);


    const equipmentSection = renderEquipmentSheet({
      name: hero.name,
      portrait: portraitUrl,
      items: hero.equipment.map(item => ({ ...item, detail: 'Équipement du domaine' })),
    }, createDungeonAction);


    const portraitSection = createElement('section', 'hero-portraits');
    portraitSection.append(createHeading('Portrait', 'Choisissez votre apparence'));
    const portraitGrid = createElement('div', 'portrait-grid');
    for (const portrait of hero.portraits) {
      const option = createElement('article', `portrait-option${portrait.selected ? ' is-selected' : ''}`);
      const image = createElement('img');
      image.src = portrait.url;
      image.alt = portrait.title;
      option.append(image, createElement('p', undefined, portrait.title), createDungeonAction(portrait.action));
      portraitGrid.append(option);
    }
    portraitSection.append(portraitGrid);
    const sheet = createElement('div', 'character-sheet hero-sheet');
    const identity = createElement('aside', 'sheet-identity');
    const appearance = createElement('div','soul-portrait');
    appearance.dataset.condition = hero.soul.fragmentation ? 'fragmented' : hero.soul.mutations.length ? 'altered' : 'stable';
    appearance.append(portraitPreview);
    identity.append(createElement('p', 'eyebrow', hero.classTitle),
      createElement('h3', 'raider-name', hero.name), appearance, renderPlayerResources(dungeon), progression,
      createElement('p', undefined, `Cohérence ${hero.soul.coherence}/100 · Charge ${hero.soul.load}/${hero.soul.capacity}`));
    sheet.append(identity, renderProfileTabs('Character sections', [
      ...soulTabs(dungeon, async payload => {
        try {
          await post(`/dungeons/${DUNGEON_ID}/actions/soul-action`, payload);
          await refresh();
        } catch (error) { showToast(error.message, 'error'); }
      }),
      ['Péchés', renderSinSkills(hero.sin, createDungeonAction)],
      ['Character', card], ['Stats', statsSection], ['Derived Stats', derivedSection], ['Skills', skillsSection],
      ['Équipement', equipmentSection], ['Portrait', portraitSection],
    ], selection));
    section.append(sheet);
    return section;
  }

  function readFileAsDataUrl(file) {
    return new Promise((resolve, reject) => {
      const reader = new globalThis.FileReader();
      reader.addEventListener('load', () => {
        if (typeof reader.result === 'string') {
          resolve(reader.result);
        } else {
      reject(new Error('Impossible de lire le portrait sélectionné.'));
        }
      });
      reader.addEventListener('error', () => {
      reject(reader.error ?? new Error('Impossible de lire le portrait sélectionné.'));
      });
      reader.readAsDataURL(file);
    });
  }

  return { renderHeroPage };
}
