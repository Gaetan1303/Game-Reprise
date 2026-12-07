/**
 * NarrativeOverlay — non-blocking story overlay (*Royaume Déchu* prologue).
 *
 * Rendered on top of every screen while the backend exposes a
 * `dungeon.narrative` step. The overlay never blocks the underlying
 * `GameView`: raid actions remain reachable, and the "Passer le tutoriel"
 * button is always available (skip = valid game state, see US 6.1).
 */

export function createNarrativeOverlay({ createElement }) {
  function renderNarrativeOverlay(narrative, { onContinue, onChoice, onSkip }) {
    const overlay = createElement('div', 'narrative-overlay');
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-label', `Narration — ${narrative.speaker}`);

    const card = createElement('article', 'narrative-card');
    card.append(createElement('p', 'narrative-speaker', narrative.speaker));
    card.append(createElement('p', 'narrative-text', narrative.text));

    const actions = createElement('div', 'narrative-actions');
    if (Array.isArray(narrative.choices) && narrative.choices.length > 0) {
      for (const choice of narrative.choices) {
        const button = createElement('button', 'narrative-choice', choice.label);
        button.type = 'button';
        button.addEventListener('click', () => onChoice(choice.id));
        actions.append(button);
      }
    } else {
      const button = createElement('button', 'narrative-continue', 'Continuer');
      button.type = 'button';
      button.addEventListener('click', () => onContinue());
      actions.append(button);
    }

    const skip = createElement('button', 'narrative-skip', 'Passer le tutoriel');
    skip.type = 'button';
    skip.addEventListener('click', () => {
      if (globalThis.confirm('Passer le tutoriel ? L\u2019histoire reprendra au prochain jalon.')) {
        onSkip();
      }
    });
    actions.append(skip);

    card.append(actions);
    overlay.append(card);
    return overlay;
  }

  return { renderNarrativeOverlay };
}
