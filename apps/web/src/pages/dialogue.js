import { conversationFrame } from '../ui/conversation-frame.js';
export function dialogueActionGroup(action) {
  if (action.id.startsWith('tsunade-quest-') || action.id.startsWith('taverniere-quest-') || action.id.startsWith('turnin:') || action.id === 'ask-quest') return 'Quêtes et aventures';
  if (action.category === 'psychic' || action.id === 'hypnotize') return 'Pouvoirs';
  if (['romantic', 'exchange', 'intimate'].includes(action.category) || ['private-meeting', 'apologize'].includes(action.id)) return 'Relations';
  return 'Conversation';
}

import { calm } from '../ui/motion.js';
import { createElement } from '../ui/dom.js';
import { createPortrait } from '../ui/portrait.js';
import { resolveApiAssetUrl } from '../game-api.js';

/**
 * Interface Visual Novel d'une session de dialogue (rendu pur).
 * L'état vient exclusivement du DTO du moteur ; chaque action renvoie un
 * nouveau DTO et le contrôleur remplace le contenu sans rechargement.
 */

function meter(label, value, max = 100) {
  const wrap = createElement('div', 'dialogue-meter');
  wrap.append(createElement('span', 'dialogue-meter-label', `${label} · ${Math.max(0, Math.ceil(value))}/${max}`));
  const progress = createElement('progress');
  progress.max = max;
  progress.value = Math.max(0, value);
  progress.setAttribute('aria-label', label);
  wrap.append(progress);
  return wrap;
}

function speakerLabel(speaker, fallback) {
  if (speaker === 'narration' || speaker === 'you') return speaker === 'you' ? fallback : 'Narration';
  return speaker;
}

function sidePanel(portrait, gauges, role) {
  const aside = createElement('aside', `dialogue-side dialogue-side-${role}`);
  aside.append(createPortrait({
    src: portrait.portrait,
    alt: `${portrait.name} portrait`,
    className: 'portrait',
    placeholder: 'Portrait indisponible',
  }));
  const details = createElement('div', 'dialogue-side-details');
  details.append(createElement('h4', undefined, portrait.name));
  details.append(createElement('small', 'muted', portrait.title || '—'));
  if (portrait.status) {
    const stateLabel = portrait.status.hypnoActive ? 'Sous hypnose · break' : portrait.status.stage.replace('_', ' ');
    details.append(createElement('small', 'dialogue-status', stateLabel));
  }
  const gaugeList = createElement('div', 'dialogue-gauges');
  for (const [label, value] of gauges) gaugeList.append(meter(label, value));
  details.append(gaugeList);
  aside.append(details);
  return aside;
}

function render(dto, handlers, actionScene = null) {
  const { overlay, card } = conversationFrame(createElement, { className: 'dialogue-overlay', label: 'Conversation — ' + dto.target.name });
  card.classList.add('dialogue-card', 'dialogue-card-vn');
  const narrative = dto.actions.some(action => action.id.startsWith('tsunade-quest-choice-') || action.id.startsWith('turnin:'));
  card.dataset.mode = narrative ? 'narrative' : 'social';
  if (actionScene?.animation === 'lust') card.classList.add('has-lust-scene');

  const header = createElement('header', 'dialogue-header');
  const place = createElement('p', 'dialogue-place');
  const contextLabel = `${dto.locationName} · ${dto.context.label}`;
  place.append(createElement('span', undefined, contextLabel));
  place.append(createElement('span', 'muted', dto.context.witnesses > 0 ? `· ${dto.context.witnesses} témoin(s)` : '· à l’écart des regards'));
  header.append(createElement('strong', 'dialogue-title', dto.target.name), place);
  const close = createElement('button', 'dialogue-close', '✕');
  close.type = 'button';
  close.setAttribute('aria-label', 'Fermer la conversation');
  close.addEventListener('click', () => handlers.onClose());
  if (dto.resources) header.append(createElement('small', 'dialogue-resources', dto.resources.gold + ' or · ' + dto.resources.coherence + ' COH · ' + dto.resources.mana + ' mana'));
  header.append(close);
  const settings = globalThis.document.querySelector?.('#settings-dialog');
  if (settings) {
    const save = createElement('button', 'action-button dialogue-save', 'Sauvegarde');
    save.type = 'button';
    save.addEventListener('click', () => {
      settings.inert = false;
      settings.addEventListener('close', () => {
        if (overlay.isConnected) {
          settings.inert = true;
          save.focus();
        }
      }, { once: true });
      settings.showModal();
    });
    header.append(save);
  }
  card.append(header);

  const stage = createElement('div', 'dialogue-stage');
  if (dto.background) stage.style.backgroundImage = `linear-gradient(rgb(18 14 26 / .84), rgb(18 14 26 / .94)), url("${resolveApiAssetUrl(dto.background)}")`;
  stage.append(sidePanel(dto.you, [
    ['Familiarité', dto.relation.familiarity],
    ['Confiance', dto.relation.trust],
    ['Affinité', (dto.relation.affinity + 100) / 2],
  ], 'hero'));

  const main = createElement('div', 'dialogue-main');
  if (dto.quest?.id === 'tsunade-debt') {
    const quest = createElement('section', 'dialogue-quest');
    quest.setAttribute('aria-label', 'Journal de la quête de Tsunade');
    quest.append(createElement('p', 'dialogue-quest-chapter', `Chapitre ${dto.quest.chapter} · La dette des âmes`));
    quest.append(createElement('p', 'dialogue-quest-objective', dto.quest.objective));
    if (dto.quest.secretQuest) {
      const secret = dto.quest.secretQuest;
      quest.append(createElement('p', 'dialogue-quest-secret', `Quête secrète · La voie du péché : avarice · ${secret.status === 'active' ? 'en cours' : 'terminée'}`));
    }
    if (dto.quest.game) {
      quest.append(createElement('p', 'dialogue-quest-tokens', `Jetons de la maison : ${dto.quest.tokens}`));
      if (dto.quest.game === 'blackjack') {
        const cards = values => values.map(value => value === 1 ? 'As' : value <= 10 ? String(value) : ['Valet', 'Dame', 'Roi'][value - 11]).join(' · ');
        quest.append(createElement('p', 'dialogue-quest-cards', `Ta main : ${cards(dto.quest.playerCards)}${dto.quest.dealerCards ? ` · Croupier : ${cards(dto.quest.dealerCards)}` : ''}`));
      }
      if (dto.quest.result) quest.append(createElement('p', 'dialogue-quest-result', `Résultat : ${dto.quest.result === 'win' ? 'gagné' : dto.quest.result === 'loss' ? 'perdu' : 'égalité'}`));
    }
    if (dto.quest.clues.length) {
      const clues = createElement('ul', 'dialogue-quest-clues');
      for (const clue of dto.quest.clues) clues.append(createElement('li', undefined, clue.label));
      quest.append(clues);
    }
    main.append(quest);
  }
  const speaker = createElement('p', 'dialogue-speaker', speakerLabel(dto.speaker, dto.you.name));
  main.append(speaker);
  const text = createElement('p', 'dialogue-text');
  for (const word of dto.text.match(/\S+\s*|\s+/gu) ?? []) text.append(createElement('span', undefined, word));
  main.append(text);
  const reveal = createElement('button', 'dialogue-reveal', 'Afficher toute la réplique');
  reveal.type = 'button';
  reveal.hidden = calm();
  main.append(reveal);
  if (dto.line) main.append(createElement('p', 'dialogue-resolution', dto.line));
  if (actionScene?.animation === 'geass' || actionScene?.animation === 'lust') {
    const scene = createElement('figure', `dialogue-action-scene dialogue-action-scene-${actionScene.animation}`);
    const image = createElement('img');
    image.src = actionScene.image;
    image.alt = actionScene.label;
    scene.append(image, createElement('figcaption', undefined, actionScene.label));
    main.append(scene);
  }

  const history = createElement('details', 'dialogue-history');
  history.append(createElement('summary', undefined, `Historique (${dto.history.length})`));
  const log = createElement('div', 'dialogue-history-log');
  for (const entry of [...dto.history].slice(-30).reverse()) {
    const line = createElement('p', 'dialogue-history-line');
    line.append(createElement('strong', undefined, `${speakerLabel(entry.speaker, dto.you.name)} · `));
    line.append(globalThis.document.createTextNode(entry.text));
    log.append(line);
  }
  history.append(log);
  main.append(history);

  const facts = createElement('p', 'dialogue-facts muted');
  const topics = dto.relation.topics.length ? ` Sujets découverts : ${dto.relation.topics.join(', ')}.` : '';
  facts.textContent = `Rencontres : ${dto.relation.encounterCount}.${topics}`;
  main.append(facts);
  stage.append(main);

  stage.append(sidePanel(dto.target, [
    ['Méfiance · ' + (dto.relation.suspicionLabel ?? ''), dto.relation.suspicion],
  ], 'npc'));
  card.append(stage);

  const actions = createElement('footer', 'dialogue-actions');
  const groups = new Map();
  for (const action of dto.actions) {
    if (narrative && !action.enabled) continue;
    if (narrative && !action.id.startsWith('tsunade-quest-choice-') && !action.id.startsWith('turnin:') && action.id !== 'end') continue;
    const group = dialogueActionGroup(action);
    if (!groups.has(group)) {
      const section = createElement('details', 'dialogue-action-group');
      section.open = group === 'Quêtes et aventures' || (!narrative && group === 'Conversation');
      section.append(createElement('summary', undefined, group));
      groups.set(group, section);
      actions.append(section);
    }
    const button = createElement('button', `action-button dialogue-action dialogue-action-${action.category}`);
    button.type = 'button';
    button.dataset.enabled = String(action.enabled);
    button.dataset.actionId = action.id;
    const chance = action.chance == null ? '' : ` · ${action.chance} %`;
    button.textContent = action.cost ? `${action.label} (${action.cost})${chance}` : `${action.label}${chance}`;
    button.disabled = !action.enabled;
    button.title = action.disabledReason || '';
    button.addEventListener('click', () => {
      if (button.disabled) return;
      button.disabled = true;
      handlers.onAction(action.id);
    });
    const control = createElement('div', 'dialogue-action-control');
    control.append(button);
    if (!action.enabled && action.disabledReason) control.append(createElement('small', 'disabled-reason', action.disabledReason));
    groups.get(group).append(control);
  }
  card.append(actions);

  overlay.append(card);
  return overlay;
}

export function renderDialogueOverlay(dto, handlers) {
  return render(dto, handlers);
}

/**
 * Contrôleur de session : ouverture, exécution d'action, fermeture.
 * Chaque réponse remplace le contenu de l'overlay en place (pas de
 * rechargement complet) ; la fermeture seule déclenche un rafraîchissement.
 */
export function createDialogueController({ post, request, dungeonId, showToast, refresh }) {
  let current = null;
  let busy = false;
  let opener;
  let session = 0;
  let dispose = () => {};
  const background = new Map();

  // Une erreur réseau (fetch refusé, réponse perdue) n'a pas de statut HTTP.
  function isNetworkError(error) {
    return typeof error?.status !== 'number';
  }

  // Rejeu avec le MÊME commandId : le serveur rejoue le reçu d'idempotence sans
  // ré-exécuter l'action, donc une action sociale déjà payée n'est jamais relancée.
  async function postWithReplay(path, body) {
    try {
      return await post(path, body);
    } catch (error) {
      if (!isNetworkError(error)) throw error;
      return await post(path, body);
    }
  }

  // Après une réponse perdue, on relit l'état autoritaire du jeu plutôt que de
  // ré-exécuter la commande : un combat actif remplace l'overlay, une session
  // toujours active est remontée avec sa révision courante, et une remise de
  // quête suspendue n'est jamais fermée ni consommée.
  async function recoverAuthoritativeState(token) {
    try {
      const [dungeon, dialogueState] = await Promise.all([
        request(`/dungeons/${dungeonId}`),
        request(`/dungeons/${dungeonId}/dialogue`),
      ]);
      if (token !== session) return;
      const fresh = dialogueState?.dialogue ?? null;
      const sameSession = fresh !== null && current !== null && fresh.dialogueId === current.dialogueId;
      const inCombat = dungeon.view === 'urban-combat' || dungeon.urbanBattle !== null;
      if (!inCombat && sameSession && fresh.status === 'ACTIVE') {
        mount(fresh);
        return;
      }
      unmount();
      await refresh();
    } catch {
      showToast('Connexion perdue. L’écran se resynchronisera au prochain actualiser.', 'error');
    }
  }

  function revealLine(overlay) {
    const reveal = overlay.querySelector('.dialogue-reveal');
    const words = [...overlay.querySelectorAll('.dialogue-text span')];
    const animations = calm() ? [] : words.map((word, i) => word.animate(
      [{ opacity: 0 }, { opacity: 1 }],
      { duration: 160, delay: i * Math.min(42, 1400 / words.length), fill: 'backwards' },
    ));
    const finish = () => {
      for (const animation of animations) animation.cancel();
      if (reveal === globalThis.document.activeElement) overlay.querySelector('.dialogue-action')?.focus();
      reveal.hidden = true;
    };
    animations.at(-1)?.addEventListener('finish', finish, { once: true });
    reveal.addEventListener('click', finish);
    globalThis.addEventListener('realm-motion', finish);
    overlay.addEventListener('keydown', event => {
      if (event.key === 'Escape') {
        event.preventDefault();
        if (!reveal.hidden) finish();
        else void close();
      }
      if (event.key === 'Tab') {
        const controls = [...overlay.querySelectorAll('button:not(:disabled):not([hidden]),summary')];
        if (event.shiftKey && event.target === controls[0]) {
          event.preventDefault();
          controls.at(-1)?.focus();
        } else if (!event.shiftKey && event.target === controls.at(-1)) {
          event.preventDefault();
          controls[0]?.focus();
        }
      }
    });
    dispose = () => { globalThis.removeEventListener('realm-motion', finish); finish(); };
  }

  function mount(dto, actionScene = null) {
    dispose();
    current = dto;
    const existing = globalThis.document.querySelector('.dialogue-overlay');
    const historyOpen = existing?.querySelector('.dialogue-history')?.open;
    const historyScroll = existing?.querySelector('.dialogue-history-log')?.scrollTop ?? 0;
    const overlay = render(dto, {
      onAction: (actionId) => void runAction(actionId),
      onClose: () => void close(),
    }, actionScene);
    if (existing !== null) existing.replaceWith(overlay);
    else {
      for (const element of globalThis.document.body.children) {
        background.set(element, element.inert);
        element.inert = true;
      }
      globalThis.document.body.append(overlay);
    }
    overlay.querySelector('.dialogue-history').open = Boolean(historyOpen);
    overlay.querySelector('.dialogue-history-log').scrollTop = historyScroll;
    revealLine(overlay);
    overlay.querySelector('.dialogue-action:not(:disabled)')?.focus({ preventScroll: true });
  }

  function unmount() {
    session++;
    dispose();
    dispose = () => {};
    current = null;
    for (const [element, inert] of background) element.inert = inert;
    background.clear();
    globalThis.document.querySelector('.dialogue-overlay')?.remove();
  }

  async function send(id, payload) {
    const token = session;
    busy = true;
    const overlay = globalThis.document.querySelector('.dialogue-overlay');
    overlay?.setAttribute('aria-busy', 'true');
    const body = { ...payload, commandId: globalThis.crypto.randomUUID() };
    try {
      const result = await postWithReplay(`/dungeons/${dungeonId}/actions/${id}`, body);
      return token === session ? result : null;
    } catch (error) {
      if (token !== session) return null;
      if (isNetworkError(error)) {
        await recoverAuthoritativeState(token);
        return null;
      }
      if (error?.status === 409) {
        await recoverAuthoritativeState(token);
        return null;
      }
      const message = error instanceof Error ? error.message : 'La conversation n’a pas pu continuer.';
      showToast(message, 'error', { status: error?.status });
      if (overlay) {
        overlay.querySelector('.dialogue-error')?.remove();
        const feedback = createElement('p', 'dialogue-error', message);
        feedback.setAttribute('role', 'alert');
        overlay.querySelector('.dialogue-main').append(feedback);
      }
      return null;
    } finally {
      busy = false;
      overlay?.removeAttribute('aria-busy');
      for (const button of overlay?.querySelectorAll('.dialogue-action') ?? []) button.disabled = button.dataset.enabled !== 'true';
    }
  }

  async function leave() {
    unmount();
    await refresh();
    const matches = [...globalThis.document.querySelectorAll('button')].filter(button => button.textContent === opener?.label);
    matches[opener?.index]?.focus({ preventScroll: true });
  }

  async function runAction(actionId) {
    if (current === null || busy) return;
    const result = await send('dialogue-action', {
      dialogueId: current.dialogueId,
      revision: current.revision,
      actionId,
    });
    if (result?.dialogue?.line) showToast(result.dialogue.line, 'success', {
      category: 'Dialogue', id: 'dialogue-' + current.dialogueId + '-' + current.revision,
    });
    if (result?.dialogue !== undefined && result?.dialogue !== null) {
      if (result.dialogue.status === 'CLOSED') {
        await leave();
        return;
      }
      mount(result.dialogue, result.actionScene ?? null);
    } else if (result?.dialogue === null) {
      await leave();
    }
  }

  async function open(npcId) {
    if (busy || current) return;
    const active = globalThis.document.activeElement;
    const label = active?.textContent;
    opener = { label, index: [...globalThis.document.querySelectorAll('button')].filter(button => button.textContent === label).indexOf(active) };
    const result = await send('start-dialogue', { npcId });
    if (result?.dialogue !== undefined && result?.dialogue !== null) mount(result.dialogue);
  }

  async function close() {
    if (busy || !current) return;
    if (await send('end-dialogue', { dialogueId: current.dialogueId })) await leave();
  }

  return { openDialogue: open, dismiss: unmount, resume: mount };
}
