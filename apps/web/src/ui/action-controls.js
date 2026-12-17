const ROOM_ACTION_TOASTS = {
  'build-room': () => 'Chambre construite — un nouvel étage rejoint le donjon.',
  'place-monster': (action) =>
    `${describeOccupant(action)} now guards this room.`,
  'place-trap': (action) =>
    `${describeOccupant(action)} set in this room.`,
  'arm-trap': () => 'Piège armé.',
  'disarm-trap': () => 'Piège désarmé.',
  'remove-occupant': () => 'Chambre vidée.',
  'upgrade-room': () => 'Chambre améliorée.',
  'assign-slave': () => 'Esclave affecté à cette chambre.',
  'unassign-slave': () => 'Esclave renvoyé dans les quartiers.',
  'train-slave': () => 'Séance d’entraînement au charme terminée.',
  'recover-slave': () => 'Votre esclave récupère.',
  'train-monster': () => 'Créature entraînée — elle devient plus puissante.',
  'evolve-monster': () => 'Créature évoluée.',
  'move-room-up': () => 'Chambre remontée.',
  'move-room-down': () => 'Chambre descendue.',
};

const ACTION_LABELS_FR = {
  'open-dungeon-manager': 'Gestion du donjon',
  'open-slave-rooms': 'Chambres des esclaves',
  'open-buildings': 'Bâtiments et atelier',
  'open-amenities': 'Aménagements',
  'open-town': 'Ville',
  'open-guidebook': 'Guide du royaume',
  'open-encyclopedia': 'Encyclopédie',
  'open-slave-packs': 'Packs d’esclaves',
  'save-load': 'Sauvegarder / Charger',
  'end-day': 'Terminer la journée',
  'start-game': 'Commencer la partie',
  'open-raid-diary': 'Journal des raids',
  'open-villages': 'Villages',
  'open-church': 'Église',
  'open-merchants': 'Marchands',
  'open-factions': 'Factions',
  'open-faction-war': 'Guerre des factions',
  'open-npcs': 'Personnages',
  'open-sewer': 'Égouts',
  'advance-raid': 'Faire avancer le raid',
  'continue-raid': 'Continuer le raid',
  'return-to-dungeon': 'Retour au donjon',
  'resolve-capture': 'Résoudre la capture',
  'skip-tutorial': 'Passer le tutoriel',
  'edit-layout': 'Modifier la disposition',
  'upgrade-research': 'Améliorer la recherche',
  'craft-item': 'Fabriquer',
  'construct-building': 'Construire le bâtiment',
  'upgrade-building': 'Améliorer le bâtiment',
  'build-amenity': 'Construire l’aménagement',
  'enter-amenity': 'Entrer dans l’aménagement',
  'back-to-amenities': 'Retour aux aménagements',
  'purchase-market-slave': 'Acheter',
  'assign-slave-job': 'Affecter le métier',
  'recall-slave': 'Rappeler l’esclave',
  'train-slave-stat': 'Entraîner',
  'train-slave-skill': 'Entraîner la compétence',
  'purchase-spell': 'Acheter le sort',
  'equip-skill': 'Équiper',
  'unequip-skill': 'Déséquiper',
  'equip-equipment': 'Équiper',
  'unequip-equipment': 'Déséquiper',
  'set-portrait': 'Choisir ce portrait',
};

function describeOccupant(action) {
  return action.label
    .replace(/^Free\s*·\s*/, '')
    .replace(/\s*·\s*\d+\s+Gold$/, '');
}

function startSpankAudio() {
  const AudioContext = globalThis.AudioContext;
  try {
    return typeof AudioContext === 'function' ? new AudioContext() : null;
  } catch {
    return null;
  }
}

function playSpankAudio(context) {
  if (context === null) {
    return;
  }
  void context.resume().then(() => {
    const now = context.currentTime;
    const buffer = context.createBuffer(1, Math.floor(context.sampleRate * 0.12), context.sampleRate);
    const samples = buffer.getChannelData(0);
    for (let index = 0; index < samples.length; index += 1) {
      samples[index] = Math.random() * 2 - 1;
    }

    const noise = context.createBufferSource();
    noise.buffer = buffer;
    const filter = context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1_800, now);
    const noiseGain = context.createGain();
    noiseGain.gain.setValueAtTime(0.42, now);
    noiseGain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    noise.connect(filter).connect(noiseGain).connect(context.destination);
    noise.start(now);
    noise.stop(now + 0.12);

    const thump = context.createOscillator();
    thump.type = 'sine';
    thump.frequency.setValueAtTime(115, now);
    thump.frequency.exponentialRampToValueAtTime(55, now + 0.09);
    const thumpGain = context.createGain();
    thumpGain.gain.setValueAtTime(0.34, now);
    thumpGain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    thump.connect(thumpGain).connect(context.destination);
    thump.onended = () => {
      void context.close();
    };
    thump.start(now);
    thump.stop(now + 0.09);
  }).catch((error) => {
    globalThis.console.warn('Could not play the Spank sound effect.', error);
    void context.close();
  });
}

export function showActionScene(scene, createElement, spellResult) {
  const dialog = createElement('dialog', 'action-scene');
  dialog.setAttribute('aria-label', scene.label);
  if (scene.animation) dialog.classList.add(`action-scene--${scene.animation}`);
  const image = createElement('img');
  image.src = scene.image;
  image.alt = scene.label;
  image.addEventListener('error', () => { image.hidden = true; }, { once: true });
  const close = createElement('button', 'action-button', 'Continuer');
  close.type = 'button';
  close.addEventListener('click', () => dialog.close());
  dialog.addEventListener('close', () => dialog.remove(), { once: true });
  dialog.append(image, createElement('strong', undefined, scene.label));
  if (spellResult && (spellResult.lustGained > 0 || spellResult.manaStolen > 0)) {
    dialog.append(createElement('p', undefined,
      `Luxure +${spellResult.lustGained} · Mana récupérée ${spellResult.manaStolen}`));
  }
  dialog.append(close);
  globalThis.document.body.append(dialog);
  dialog.showModal();
}

export function createActionControls({
  createElement,
  createArtwork,
  confirmAction,
  showToast,
  refresh,
  roomDialog,
  showRoomDialog,
  getSelectedDungeonRoomId,
  dungeonActionHandlers,
  roomActionHandlers,
}) {
  let actionPending = false;

  function actionLabel(action) {
    if (ACTION_LABELS_FR[action.id] !== undefined) return ACTION_LABELS_FR[action.id];
    return action.label
      .replace(/^Free\b/, 'Libre')
      .replace(/\bGold\b/g, 'or')
      .replace(/\bMaterials\b/g, 'matériaux');
  }
  function createActionButton(action, handler, className = 'action-button') {
    const wrapper = createElement('div', 'action-wrap');
    const button = createElement('button', className, actionLabel(action));
    button.dataset.actionId = action.id;
    button.disabled = !action.enabled;
    if (!action.enabled && action.disabledReason) button.title = action.disabledReason;
    if (action.confirm !== undefined) {
      button.dataset.confirm = action.confirm;
    }
    button.addEventListener('click', async () => {
      if (button.disabled || actionPending) return;
      actionPending = true;
      if (button.dataset.confirm !== undefined && (await confirmAction(button.dataset.confirm)) !== true) {
        actionPending = false;
        return;
      }
      const progressionControl = wrapper.closest('.progression-detail') !== null;
      const restoreProgressionFocus = () => {
        if (progressionControl && !wrapper.isConnected) {
          globalThis.document.querySelector('.raider-tab-panel:not([hidden]) .progression-detail h3')?.focus({ preventScroll: true });
        }
      };
      const isSpank = action.id === 'cast-spell' && action.payload?.spellId === 'spank';
      const spankAudio = isSpank ? startSpankAudio() : null;
      button.disabled = true;
      wrapper.setAttribute('aria-busy', 'true');
      let result;
      try {
        result = await handler(action);
      } catch (error) {
        if (spankAudio !== null) {
          void spankAudio.close();
        }
        showToast(error instanceof Error ? error.message : 'L’action a échoué.', 'error');
        try {
          await refresh();
          restoreProgressionFocus();
        } catch { /* La vue courante reste disponible pour réessayer. */ }
        actionPending = false;
        button.disabled = !action.enabled;
        wrapper.removeAttribute('aria-busy');
        return;
      }

      try {
        if (result?.actionScene) showActionScene(result.actionScene, createElement, result.spellResult);
        const roomToast = ROOM_ACTION_TOASTS[action.id];
        if (roomToast !== undefined) {
          showToast(roomToast(action));
        } else if (action.id === 'end-day') {
          const unpaidUpkeep = BigInt(result.economy.upkeepShortfall);
          showToast(
            `Jour ${result.day} terminé · +${result.economy.income} or · ` +
              `${result.economy.upkeepPaid}/${result.economy.upkeep} upkeep paid · Raiders incoming` +
              (unpaidUpkeep > 0n ? ` · ${unpaidUpkeep} upkeep unpaid` : ''),
          );
        } else if (action.id === 'start-game') {
          showToast('Votre personnage et vos premières défenses sont prêts.');
        } else if (action.id === 'cast-spell') {
          if (isSpank) {
            playSpankAudio(spankAudio);
            const recovered = result.spellResult?.manaStolen ?? 0;
            showToast(
              recovered > 0
                ? `Spank cast — recovered ${recovered} Mana.`
                : 'Spank cast.',
            );
          } else {
          showToast('Sort lancé.');
          }
        } else if (action.id === 'shadow-strike') {
          showToast('Frappe d’ombre infligée.');
        } else if (action.id === 'advance-raid') {
          showToast('Les raiders avancent.');
        } else if (action.id === 'end-battle-turn') {
          showToast('Le tour est résolu.');
        } else if (action.id === 'battle-command') {
          showToast('Vos troupes ont reçu leurs ordres.');
        } else if (action.id === 'return-to-dungeon') {
          showToast('Rapport du raid enregistré.');
        } else if (action.id === 'resolve-capture') {
          showToast('Résolution de la capture enregistrée.');
        } else if (action.id === 'perform-domination') {
          showToast('Elle se soumet à votre domination.');
        } else if (action.id === 'enter-town-location') {
          showToast('Entrée dans le lieu…');
        } else if (action.id === 'enter-amenity') {
          showToast('Ouverture de la chambre…');
        } else if (action.id === 'build-amenity') {
          showToast('Aménagement construit.');
        } else if (['unlock-skill', 'upgrade-skill', 'equip-skill', 'unequip-skill', 'sin-learn', 'upgrade-spell'].includes(action.id) ||
          action.id === 'soul-action' && ['learn', 'prepare', 'reset-talent'].includes(action.payload?.mode)) {
          showToast('Progression enregistrée.');
        }
        if (
          action.id === 'open-room' &&
          result.room !== undefined &&
          getSelectedDungeonRoomId() === null
        ) {
          showRoomDialog(result.room);
        } else if (
          roomDialog.open &&
          result.room !== undefined &&
          getSelectedDungeonRoomId() === null
        ) {
          showRoomDialog(result.room);
        }
        try {
          await refresh();
          restoreProgressionFocus();
        } catch (error) {
          // La commande a déjà été validée côté serveur : ne pas la signaler
          // comme échouée si seule la resynchronisation de l'écran échoue.
          showToast(error instanceof Error ? `Action réussie, affichage à actualiser : ${error.message}` : 'Action réussie, affichage à actualiser.', 'warning');
        }
      } catch (error) {
        if (spankAudio !== null) {
          void spankAudio.close();
        }
        showToast(error instanceof Error ? error.message : 'L’action a échoué.', 'error');
        try {
          await refresh();
          restoreProgressionFocus();
        } catch { /* The previous view remains available for retry. */ }
      } finally {
        actionPending = false;
        button.disabled = !action.enabled;
        wrapper.removeAttribute('aria-busy');
      }
    });
    wrapper.append(button);
    if (action.minutes > 0) wrapper.append(createElement('small', 'jrpg-action-time', `${action.minutes} min`));
    if (action.description) wrapper.append(createElement('small', 'jrpg-action-description', action.description));
    if (!action.enabled) {
      wrapper.append(createElement('span', 'disabled-reason', action.disabledReason));
    }
    return wrapper;
  }

  function createDungeonAction(action) {
    const handler = dungeonActionHandlers[action.id];
    if (handler === undefined) {
      throw new Error(`No frontend handler is registered for action "${action.id}".`);
    }
    const style = action.id === 'end-day'
      ? 'primary-button'
      : action.id === 'end-battle-turn'
        ? 'turn-end-button'
        : 'action-button';
    return createActionButton(action, handler, style);
  }

  function createRoomAction(action, roomId) {
    const handler = roomActionHandlers[action.id];
    if (handler === undefined) {
      throw new Error(`No frontend handler is registered for action "${action.id}".`);
    }
    const control = createActionButton(action, () => handler(roomId, action));
    if (typeof action.payload?.image !== 'string') {
      return control;
    }
    const imageFallback = action.id === 'place-trap'
      ? '/images/icons/trap_icon.webp'
      : '/images/icons/creature_icon.webp';
    const card = createElement('div', 'room-action-card');
    card.append(createArtwork(action.payload.image, action.label, 'occupant-art', imageFallback));
    card.append(control);
    return card;
  }

  return { createActionButton, createDungeonAction, createRoomAction };
}
