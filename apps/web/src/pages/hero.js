import { soulTabs } from '../ui/soul-sheet.js';
import { renderStatGrid } from '../ui/stat-grid.js';
import { renderEquipmentSheet } from '../ui/equipment-card.js';
import { renderProfileTabs } from '../ui/profile-tabs.js';
import { createSpiritualWound } from '../ui/spiritual-wound.js';
import { renderAttackSummary, renderHeritages, renderSinSummary } from '../ui/hero-ultimate.js';
import { createElement, createHeading } from '../ui/dom.js';
import { renderHeroProgression } from '../ui/hero-progression.js';
import { DUNGEON_ID } from '../game-api.js';
import { playerPortraitUrl, renderPlayerResources } from '../ui/player-summary.js';

export function createHeroView({ createDungeonAction, post, request, showToast, refresh }) {
  const selection = {};
  const skillsSelection = {};
  const talentsSelection = {};

  const magicSelection = { family: 'essence' };
  const grimoireSelection = { family: 'essence', filter: 'owned' };
  let dispose = () => {};

  function disposeHeroPage() {
    dispose();
    dispose = () => {};
  }

  function renderHeroPage(dungeon) {
    const hero = dungeon.hero;
    const wound = createSpiritualWound(hero.soul.architecture);
    const controller = new globalThis.AbortController();
    dispose = () => { controller.abort(); wound.destroy(); };
    const sanctuaryView = dungeon.view === 'sanctuary';
    const section = createElement('section', 'game-section hero-page');
    const profileHeader = createElement('header', 'profile-header');
    const profilePortrait = createElement('img', 'profile-header-portrait');
    profilePortrait.alt = `${hero.name} portrait`;
    const profilePortraitUrl = playerPortraitUrl(hero);
    if (profilePortraitUrl) profilePortrait.src = profilePortraitUrl;
    const profileIdentity = createElement('div', 'profile-header-identity');
    profileIdentity.append(createElement('span', 'eyebrow', `Personnage / ${hero.name}`), createElement('h1', undefined, hero.name), createElement('p', undefined, `${hero.classTitle} · Niveau ${dungeon.level}`), createElement('small', 'muted', 'La blessure est le réceptacle des fragments de ton âme.'));
    profileHeader.append(profilePortrait, profileIdentity, wound.panel);
    section.append(profileHeader);
    const card = createElement('article', 'hero-profile-card');
    const portraitPreview = createElement('img', 'hero-portrait-preview');
    portraitPreview.alt = `${hero.name} portrait`;
    const portraitUrl = playerPortraitUrl(hero);
    if (portraitUrl) {
      portraitPreview.src = portraitUrl;
    } else {
      portraitPreview.hidden = true;
    }

    const nameLabel = createElement('label', 'field-label', 'Nom du héros');
    const nameInput = createElement('input', 'text-input');
    nameInput.maxLength = 24;
    nameInput.value = hero.name;
    nameInput.required = true;
    nameLabel.append(nameInput);
    card.append(nameLabel);
    let uploadedPortraitDataUrl;
    const portraitLabel = createElement('label', 'field-label', 'Importer un portrait');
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
    const saveButton = createElement('button', 'primary-button', 'Enregistrer le personnage');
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
        showToast('Personnage actualisé.');
      } catch (error) {
        showToast(error instanceof Error ? error.message : 'Impossible de mettre à jour le personnage.', 'error');
      } finally {
        saveButton.disabled = false;
      }
    });
    card.append(passiveTitle, passiveDescription, saveButton);


    const progression = createElement('p', 'hero-progression');
    progression.textContent = `Niveau ${hero.level} · ${hero.experience} XP · ${hero.statPoints} points de caractéristiques · ${hero.skillPoints} PG · ` +
      (hero.experienceToNextLevel > 0 ? `${hero.experienceToNextLevel} XP avant le prochain niveau` : 'Niveau maximal');


    const statsSection = createElement('section', 'hero-stats');
    statsSection.append(createHeading(
      'Statistiques',
      hero.statPoints > 0 ? `${hero.statPoints} points de caractéristiques disponibles` : 'Aucun point de caractéristique disponible',
    ));
    statsSection.append(renderStatGrid(hero.stats, createDungeonAction, { breakdown: true }));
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

    const affinities = createElement('section', 'hero-affinities');
    affinities.append(createElement('h3', undefined, 'Affinités'));
    const affinityLabels = { ESE: 'Essence', ESP: 'Esprit', TRA: 'Transfuge' };
    const affinityGrid = createElement('div', 'raider-stat-grid');
    affinityGrid.append(...(hero.affinities ?? []).map(({ id, value }) => {
      const affinity = createElement('article', 'raider-stat-card');
      affinity.append(createElement('strong', undefined, `${affinityLabels[id]} (${id})`), createElement('p', undefined, String(value)));
      return affinity;
    }));
    if (affinityGrid.children.length) statsSection.append(affinities);
    affinities.append(affinityGrid);

    const progressionPage = createElement('section', 'hero-profile-card');
    progressionPage.append(createHeading('Progression'), progression,
      createElement('p', undefined, `Chapitre ${hero.soul.chapter}`));
    const masteryList = createElement('ul', 'hero-ultimate-list');
    for (const [title, path] of Object.entries(hero.progression?.paths ?? {})) {
      if (!path.active && !path.mastery) continue;
      masteryList.append(createElement('li', undefined, `${title} · ${path.mastery} maîtrise · ${path.specialization} PS`));
    }
    progressionPage.append(createElement('h3', undefined, 'Maîtrise des voies'),
      masteryList.children.length ? masteryList : createElement('p', 'muted', 'Aucune maîtrise acquise.'));
    const archive = soulTabs(dungeon, async payload => {
      try {
        await post(`/dungeons/${DUNGEON_ID}/actions/soul-action`, payload);
        await refresh();
      } catch (error) {
        showToast(error.message, 'error', { status: error.status });
      }
    }, {
      quoteArchitecture: (ids, signal) => {
        const query = new globalThis.URLSearchParams();
        ids.forEach(id => query.append('signature', id));
        return request(`/dungeons/${DUNGEON_ID}/hero/architecture?${query}`, { signal });
      },
      wound,
      signal: controller.signal,
    });
    if (sanctuaryView) {
      section.append(createDungeonAction({ id: 'open-hero', label: 'Retour à la fiche Héros', enabled: true }));
      for (const [, panel] of archive) section.append(panel);
      section.append(renderHeroProgression(dungeon, grimoireSelection, createDungeonAction, { prepare: true }).section);
      return section;
    }
    if (archive[0]?.[2] === 'heritage') progressionPage.append(archive[0][1]);
    else if (archive[0]?.[2] === 'awakening') card.append(archive[0][1]);
    const talents = renderHeroProgression(dungeon, talentsSelection, createDungeonAction, { tree: true });
    let tabs;
    const skills = renderHeroProgression(dungeon, skillsSelection, createDungeonAction, {
      openTalent: entry => {
        tabs.querySelector('[data-section="talents"]').click();
        talents.focusEntry?.(entry);
      },
    });

    const magic = renderHeroProgression(dungeon, magicSelection, createDungeonAction, { magic: true });
    const equipmentSection = renderEquipmentSheet({
      name: hero.name,
      portrait: portraitUrl,
      items: hero.equipment.map(item => ({ ...item, detail: 'Équipement du domaine' })),
      loadouts: hero.equipmentLoadouts,
      createLoadoutAction: hero.createEquipmentLoadoutAction,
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
    portraitPreview.classList.add('hero-dashboard-portrait');
    portraitPreview.hidden = !portraitUrl;
    identity.append(createElement('p', 'eyebrow', hero.classTitle),
      createElement('h3', 'raider-name', hero.name), portraitPreview, renderPlayerResources(dungeon),
      createElement('p', undefined, `Cohérence ${hero.soul.coherence}/100 · Charge ${hero.soul.load}/${hero.soul.capacity}`));
    const tools = createElement('div', 'progression-toolbar');
    const browse = createElement('button', 'action-button', 'Catalogue des Skills');
    browse.type = 'button';
    browse.addEventListener('click', () => tabs.querySelector('[data-section="skills"]').click());
    const sanctuaryAction = {
      id: 'open-sanctuary',
      label: 'Ouvrir le Sanctuaire',
      enabled: hero.soul.sanctuary,
      disabledReason: hero.soul.sanctuaryReason,
    };
    tools.append(browse, createDungeonAction(sanctuaryAction));
    magic.section.append(createDungeonAction(sanctuaryAction));
    card.prepend(tools);
    card.append(statsSection);
    const characterDetails = createElement('details', 'info-card');
    characterDetails.append(createElement('summary', undefined, 'Portraits et valeurs dérivées'), portraitSection, derivedSection);
    card.append(characterDetails);
    tabs = renderProfileTabs('Sections du héros', [
      ['Héros', card, 'hero'],
      ['Attaques et Signal', renderAttackSummary(hero.combatSummary), 'signal'],
      ['Magie', magic.section, 'magic'],
      ['Héritages', renderHeritages(hero.soul), 'heritage'],
      ...archive.filter(([, , id]) => id === 'pacts'),
      ['LUST', renderSinSummary(hero.sin, hero.progression), 'lust'],
      ['Talents', talents.section, 'talents'],
      ['Équipement', equipmentSection, 'equipment'],
      ['Progression', progressionPage, 'progression'],
      ['Skills', skills.section, 'skills'],
    ], selection);
    sheet.append(identity, tabs);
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

  return { renderHeroPage, disposeHeroPage };
}
