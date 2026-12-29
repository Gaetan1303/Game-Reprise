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

  return { renderNarrativeOverlay };
}
