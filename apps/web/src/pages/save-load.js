import { createElement, createHeading } from '../ui/dom.js';
import { DUNGEON_ID } from '../game-api.js';

export function createSaveLoadView({ request, post, showToast, refresh }) {
  function renderSaveLoadPage() {
    const section = createElement('section', 'game-section');
    section.append(createHeading('Save / Load', 'Local game save'));
    section.append(createElement(
      'p',
      'setup-instructions',
      'Save or restore your game in this browser. Saves are available between raids.',
    ));
    const controls = createElement('div', 'save-load-controls');
    const saveButton = createElement('button', 'primary-button', 'Save to This Browser');
    saveButton.type = 'button';
    saveButton.addEventListener('click', async () => {
      saveButton.disabled = true;
      try {
        const result = await request(`/dungeons/${DUNGEON_ID}/save`);
        globalThis.localStorage.setItem('game-reprise-save-v1', result.save);
        showToast('Game saved in this browser.');
      } catch (error) {
        showToast(error instanceof Error ? error.message : 'Could not save the game.', 'error');
      } finally {
        saveButton.disabled = false;
      }
    });
    const loadButton = createElement('button', 'action-button', 'Load from This Browser');
    loadButton.type = 'button';
    loadButton.addEventListener('click', async () => {
      const save = globalThis.localStorage.getItem('game-reprise-save-v1');
      if (save === null) {
        showToast('No local save was found in this browser.', 'error');
        return;
      }
      loadButton.disabled = true;
      try {
        await post(`/dungeons/${DUNGEON_ID}/save`, { save });
        await refresh();
        showToast('Game loaded from this browser.');
      } catch (error) {
        showToast(error instanceof Error ? error.message : 'Could not load the game.', 'error');
      } finally {
        loadButton.disabled = false;
      }
    });
    controls.append(saveButton, loadButton);
    section.append(controls);
    return section;
  }

  return { renderSaveLoadPage };
}
