import { conversationFrame } from './conversation-frame.js';
/** Shared overlay for story scenes and gameplay guidance. */

export function createNarrativeOverlay({ createElement }) {
  function renderNarrativeOverlay(narrative, { onContinue, onChoice, onSkip }) {
    const { overlay, card } = conversationFrame(createElement, { className: 'narrative-overlay narrative-' + (narrative.mode ?? 'dialogue'), label: 'Narration — ' + narrative.speaker, modal: narrative.mode !== 'contextual' });
    overlay.dataset.stepId = narrative.stepId;
    card.classList.add('narrative-card');
    if (narrative.background) overlay.style.backgroundImage = `linear-gradient(#08070ab0, #08070ae8), url(${narrative.background})`;
    if (narrative.speaker) card.append(createElement('p', 'narrative-speaker', narrative.speaker));
    if (narrative.text) card.append(createElement('p', 'narrative-text', narrative.text));

    if (narrative.objective && !narrative.objective.complete) card.append(createElement('p', 'field-help', 'Objectif en cours'));
    const actions = createElement('div', 'narrative-actions');
    if (Array.isArray(narrative.choices) && narrative.choices.length > 0) {
      for (const choice of narrative.choices) {
        const button = createElement('button', 'narrative-choice', choice.seen ? `${choice.label} (lu)` : choice.label);
        button.type = 'button';
        button.addEventListener('click', () => onChoice(choice.id));
        actions.append(button);
      }
    } else if (narrative.canContinue !== false) {
      const button = createElement('button', 'narrative-continue', 'Continuer');
      button.type = 'button';
      button.addEventListener('click', () => onContinue());
      actions.append(button);
    }

    if (narrative.skippable) {
      const skip = createElement('button', 'narrative-skip', narrative.skipAction === 'skip-intro' ? 'Passer l’introduction' : 'Passer le tutoriel');
      skip.type = 'button';
      skip.addEventListener('click', () => onSkip());
      actions.append(skip);
    }

    card.append(actions);
    overlay.append(card);
    return overlay;
  }

  function renderNarrativeInstanceOverlay(narrative, {
    onAdvance,
    onChoice,
    onInterrupt,
    onResume,
    onCheckpoint,
    onClose,
  }) {
    const { overlay, card } = conversationFrame(createElement, {
      className: 'narrative-overlay narrative-instance-overlay',
      label: `Aventure — ${narrative.title}`,
    });
    overlay.dataset.instanceId = narrative.instanceId;
    card.classList.add('narrative-card', 'narrative-instance-card');
    card.append(
      createElement('h2', 'narrative-instance-title', narrative.title),
      createElement('p', 'narrative-instance-status', `${narrative.mode} · ${narrative.status}`),
    );
    if (narrative.presentation) card.append(createElement('p', 'narrative-text', narrative.presentation));
    if (narrative.waiting) {
      const deadline = narrative.waiting.deadline === null ? '' : ` · échéance ${narrative.waiting.deadline}`;
      card.append(createElement('p', 'narrative-instance-wait', `Attente : ${narrative.waiting.eventType}${deadline}`));
    }
    const actions = createElement('div', 'narrative-actions');
    if (narrative.canAdvance) {
      const advance = createElement('button', 'narrative-continue', 'Continuer');
      advance.type = 'button';
      advance.addEventListener('click', onAdvance);
      actions.append(advance);
    }
    for (const choice of narrative.choices ?? []) {
      const button = createElement('button', 'narrative-choice', `${choice.label}${choice.minutes > 0 ? ` (${choice.minutes} min)` : ''}`);
      button.type = 'button';
      button.disabled = !choice.enabled;
      button.addEventListener('click', () => { if (!button.disabled) onChoice(choice.id); });
      actions.append(button);
    }
    if (narrative.canInterrupt) {
      const interrupt = createElement('button', 'narrative-interrupt', 'Suspendre');
      interrupt.type = 'button';
      interrupt.addEventListener('click', onInterrupt);
      actions.append(interrupt);
    }
    if (narrative.canResume) {
      const resume = createElement('button', 'narrative-resume', 'Reprendre');
      resume.type = 'button';
      resume.addEventListener('click', onResume);
      actions.append(resume);
    }
    if (narrative.status === 'active' || narrative.status === 'waiting') {
      const checkpoint = createElement('button', 'narrative-checkpoint', 'Créer un checkpoint');
      checkpoint.type = 'button';
      checkpoint.addEventListener('click', onCheckpoint);
      actions.append(checkpoint);
    }
    const close = createElement('button', 'narrative-close', 'Fermer la présentation');
    close.type = 'button';
    close.addEventListener('click', onClose);
    actions.append(close);
    card.append(actions);
    overlay.append(card);
    return overlay;
  }

  return { renderNarrativeOverlay, renderNarrativeInstanceOverlay };
}
