/** Shared presentation only: each conversation keeps its own resolution engine. */
export function conversationFrame(createElement, { className, label, modal = true }) {
  const overlay = createElement('div', className);
  overlay.setAttribute('role', modal ? 'dialog' : 'region');
  overlay.setAttribute('aria-label', label);
  if (modal) overlay.setAttribute('aria-modal', 'true');
  if (modal) overlay.addEventListener('keydown', event => {
    if (event.key !== 'Tab') return;
    const controls = [...overlay.querySelectorAll('button:not(:disabled), [role=button][tabindex="0"], summary, a[href], input:not(:disabled), select:not(:disabled), textarea:not(:disabled)')]
      .filter(element => !element.hidden && element.getClientRects().length > 0);
    if (!controls.length) { event.preventDefault(); return; }
    const first = controls[0];
    const last = controls.at(-1);
    if (event.shiftKey && event.target === first || !event.shiftKey && event.target === last) {
      event.preventDefault();
      (event.shiftKey ? last : first).focus();
    }
  });
  const card = createElement('article', 'conversation-frame');
  return { overlay, card };
}
