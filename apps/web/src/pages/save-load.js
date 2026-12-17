import { createElement, createHeading } from '../ui/dom.js';
import { DUNGEON_ID } from '../game-api.js';

export function createSaveLoadView({ request, post, showToast, refresh, onLoaded }) {
  function renderSaveLoadPage() {
    const section = createElement('section', 'game-section');
    section.append(createHeading('Sauvegarder / Charger', 'Sauvegarde locale de la partie'));
    section.append(createElement(
      'p',
      'setup-instructions',
      'Sauvegardez ou restaurez votre partie dans ce navigateur. La disponibilité dépend de la version de votre partie.',
    ));
    const controls = createElement('div', 'save-load-controls');
    const status = createElement('p', 'save-load-status');
    status.setAttribute('role', 'status');
    const notify = (message, kind) => { status.textContent = message; showToast(message, kind); };
    const saveButton = createElement('button', 'primary-button', 'Sauvegarder dans ce navigateur');
    saveButton.type = 'button';
    saveButton.addEventListener('click', async () => {
      saveButton.disabled = true;
      try {
        const result = await request(`/dungeons/${DUNGEON_ID}/save`);
        globalThis.localStorage.setItem('game-reprise-save-v1', result.save);
        notify('Partie sauvegardée dans ce navigateur.');
      } catch (error) {
        notify(error instanceof Error ? error.message : 'Impossible de sauvegarder la partie.', 'error');
      } finally {
        saveButton.disabled = false;
      }
    });
    const loadButton = createElement('button', 'action-button', 'Charger depuis ce navigateur');
    loadButton.type = 'button';
    loadButton.addEventListener('click', async () => {
      const save = globalThis.localStorage.getItem('game-reprise-save-v1');
      if (save === null) {
        notify('Aucune sauvegarde locale n’a été trouvée dans ce navigateur.', 'error');
        return;
      }
      loadButton.disabled = true;
      try {
        await post(`/dungeons/${DUNGEON_ID}/save`, { save });
        onLoaded?.();
        await refresh();
        notify('Partie chargée depuis ce navigateur.');
      } catch (error) {
        notify(error instanceof Error ? error.message : 'Impossible de charger la partie.', 'error');
      } finally {
        loadButton.disabled = false;
      }
    });
    controls.append(saveButton, loadButton);
    section.append(controls, status);
    return section;
  }

  return { renderSaveLoadPage };
}
