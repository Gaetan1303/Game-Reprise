import { soulTabs } from '../ui/soul-sheet.js';
import { renderStatGrid } from '../ui/stat-grid.js';
import { renderEquipmentSheet } from '../ui/equipment-card.js';
import { renderProfileTabs } from '../ui/profile-tabs.js';
import { createElement, createArtwork, createHeading } from '../ui/dom.js';
import { DUNGEON_ID } from '../game-api.js';
import { playerPortraitUrl, renderPlayerResources } from '../ui/player-summary.js';

export function createHeroView({ createDungeonAction, post, showToast, refresh }) {
  const selection = {};

  function renderHeroPage(dungeon) {
    const hero = dungeon.hero;
    const section = createElement('section', 'game-section');
    section.append(createHeading('Character', `Level ${dungeon.level}`));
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
        showToast(error instanceof Error ? error.message : 'Could not read the portrait.', 'error');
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
        showToast(error instanceof Error ? error.message : 'Could not update character.', 'error');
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
      hero.statPoints > 0 ? `${hero.statPoints} Stat Points available` : 'No Stat Points available',
    ));
    statsSection.append(renderStatGrid(hero.stats, createDungeonAction));

    const skillsSection = createElement('section', 'hero-skills');
    skillsSection.append(createHeading(
      'Skills',
      hero.skillPoints > 0 ? `${hero.skillPoints} Skill Points available` : 'No Skill Points available',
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
    portraitSection.append(createHeading('Portrait', 'Choose your appearance'));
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
      ['Character', card], ['Stats', statsSection], ['Skills', skillsSection],
      ['Equipment', equipmentSection], ['Portrait', portraitSection],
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
          reject(new Error('Could not read the selected portrait.'));
        }
      });
      reader.addEventListener('error', () => {
        reject(reader.error ?? new Error('Could not read the selected portrait.'));
      });
      reader.readAsDataURL(file);
    });
  }

  return { renderHeroPage };
}
