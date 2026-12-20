import { createElement } from '../ui/dom.js';
import { createPortrait } from '../ui/portrait.js';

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
  const overlay = createElement('div', 'dialogue-overlay');
  overlay.setAttribute('role', 'dialog');
  overlay.setAttribute('aria-label', `Conversation — ${dto.target.name}`);

  const card = createElement('article', 'dialogue-card dialogue-card-vn');
  if (actionScene?.animation === 'lust') card.classList.add('has-lust-scene');

  const header = createElement('header', 'dialogue-header');
  const place = createElement('p', 'dialogue-place');
  const contextLabel = `${dto.locationName} · ${dto.context.label}`;
  place.append(createElement('span', undefined, contextLabel));
  place.append(createElement('span', 'muted', dto.context.witnesses > 0 ? `· ${dto.context.witnesses} témoin(s)` : '· à l’écart des regards'));
  header.append(place);
  const close = createElement('button', 'dialogue-close', '✕');
  close.type = 'button';
  close.setAttribute('aria-label', 'Fermer la conversation');
  close.addEventListener('click', () => handlers.onClose());
  header.append(close);
  card.append(header);

  const stage = createElement('div', 'dialogue-stage');
  stage.append(sidePanel(dto.you, [
    ['Familiarité', dto.relation.familiarity],
    ['Confiance', dto.relation.trust],
    ['Affinité', (dto.relation.affinity + 100) / 2],
  ], 'hero'));

  const main = createElement('div', 'dialogue-main');
  const speaker = createElement('p', 'dialogue-speaker', speakerLabel(dto.speaker, dto.you.name));
  main.append(speaker);
  main.append(createElement('p', 'dialogue-text', dto.text));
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
    ['Méfiance', dto.relation.suspicion],
  ], 'npc'));
  card.append(stage);

  const actions = createElement('footer', 'dialogue-actions');
  for (const action of dto.actions) {
    if (!action.enabled) continue;
    const button = createElement('button', `action-button dialogue-action dialogue-action-${action.category}`);
    button.type = 'button';
    const chance = action.chance === null ? '' : ` · ${action.chance} %`;
    button.textContent = action.cost ? `${action.label} (${action.cost})${chance}` : `${action.label}${chance}`;
    button.disabled = !action.enabled;
    button.title = action.disabledReason || '';
    button.addEventListener('click', () => {
      if (button.disabled) return;
      button.disabled = true;
      handlers.onAction(action.id);
    });
    actions.append(button);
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
export function createDialogueController({ post, dungeonId, showToast, refresh }) {
  let current = null;

  function mount(dto, actionScene = null) {
    current = dto;
    const existing = globalThis.document.querySelector('.dialogue-overlay');
    const overlay = render(dto, {
      onAction: (actionId) => void runAction(actionId),
      onClose: () => void close(),
    }, actionScene);
    if (existing !== null) existing.replaceWith(overlay);
    else globalThis.document.body.append(overlay);
    overlay.querySelector('.dialogue-action:not(:disabled)')?.focus();
  }

  function unmount() {
    current = null;
    globalThis.document.querySelector('.dialogue-overlay')?.remove();
  }

  async function send(id, payload) {
    try {
      return await post(`/dungeons/${dungeonId}/actions/${id}`, payload);
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'La conversation n’a pas pu continuer.', 'error');
      return null;
    }
  }

  async function runAction(actionId) {
    if (current === null) return;
    const result = await send('dialogue-action', {
      dialogueId: current.dialogueId,
      revision: current.revision,
      actionId,
    });
    if (result?.dialogue !== undefined && result?.dialogue !== null) {
      if (result.dialogue.status === 'CLOSED') {
        unmount();
        await refresh();
        return;
      }
      mount(result.dialogue, result.actionScene ?? null);
    } else if (result?.dialogue === null) {
      unmount();
      await refresh();
    }
  }

  async function open(npcId) {
    const result = await send('start-dialogue', { npcId });
    if (result?.dialogue !== undefined && result?.dialogue !== null) mount(result.dialogue);
  }

  async function close() {
    if (current !== null) await send('end-dialogue', { dialogueId: current.dialogueId });
    unmount();
    await refresh();
  }

  return { openDialogue: open, dismiss: unmount };
}
