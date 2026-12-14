import { createElement, createHeading } from '../ui/dom.js';
import { DUNGEON_ID } from '../game-api.js';

export function createSaveLoadView({ request, post, showToast, refresh }) {
  function renderSaveLoadPage() {
    const section = createElement('section', 'game-section');
    section.append(createHeading('Sauvegarder / Charger', 'Sauvegarde locale de la partie'));
    section.append(createElement(
      'p',
      'setup-instructions',
      'Sauvegardez ou restaurez votre partie dans ce navigateur. Les sauvegardes sont disponibles entre les raids.',
    ));
    const controls = createElement('div', 'save-load-controls');
    const saveButton = createElement('button', 'primary-button', 'Sauvegarder dans ce navigateur');
    saveButton.type = 'button';
    saveButton.addEventListener('click', async () => {
      saveButton.disabled = true;
      try {
        const result = await request(`/dungeons/${DUNGEON_ID}/save`);
        globalThis.localStorage.setItem('game-reprise-save-v1', result.save);
        showToast('Partie sauvegardée dans ce navigateur.');
      } catch (error) {
        showToast(error instanceof Error ? error.message : 'Impossible de sauvegarder la partie.', 'error');
      } finally {
        saveButton.disabled = false;
      }
    });
    const loadButton = createElement('button', 'action-button', 'Charger depuis ce navigateur');
    loadButton.type = 'button';
    loadButton.addEventListener('click', async () => {
      const save = globalThis.localStorage.getItem('game-reprise-save-v1');
      if (save === null) {
        showToast('Aucune sauvegarde locale n’a été trouvée dans ce navigateur.', 'error');
        return;
      }
      loadButton.disabled = true;
      try {
        await post(`/dungeons/${DUNGEON_ID}/save`, { save });
        await refresh();
        showToast('Partie chargée depuis ce navigateur.');
      } catch (error) {
        showToast(error instanceof Error ? error.message : 'Impossible de charger la partie.', 'error');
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
