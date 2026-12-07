const SVG_NS = 'http://www.w3.org/2000/svg';

const TOAST_ICONS = {
  success: 'M4 12.5 9.5 18 20 6.5',
  error: 'M6 6l12 12M18 6 6 18',
  info: 'M12 21a9 9 0 1 1 0-18 9 9 0 0 1 0 18Zm-.2-13.2h.01M11 11.6h1.1V16h.9M9.6 16h4.8',
  warning: 'M12 3.5 2.5 20.5h19L12 3.5Zm0 6.5v5m0 3h.01',
};

const CLOSE_ICON = 'M6 6l12 12M18 6 6 18';

const TOAST_DURATIONS = {
  success: 3500,
  info: 3500,
  warning: 5000,
  error: 6000,
};

const MAX_TOASTS = 4;
const LEAVE_DURATION = 200;

function createIcon(pathD, label) {
  const svg = globalThis.document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '2');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('aria-hidden', 'true');
  const path = globalThis.document.createElementNS(SVG_NS, 'path');
  path.setAttribute('d', pathD);
  svg.append(path);
  if (label !== undefined) {
    svg.setAttribute('aria-label', label);
    svg.setAttribute('role', 'img');
  }
  return svg;
}

export function createToastHost() {
  const host = globalThis.document.createElement('div');
  host.className = 'toast-host';
  host.setAttribute('role', 'status');
  host.setAttribute('aria-live', 'polite');
  globalThis.document.body.append(host);
  const active = new Set();

  function removeToast(toast) {
    active.delete(toast);
    toast.remove();
  }

  function dismissToast(toast) {
    if (!active.has(toast) || toast.classList.contains('is-leaving')) {
      return;
    }
    globalThis.clearTimeout(toast._dismissTimer);
    toast.classList.remove('is-visible');
    toast.classList.add('is-leaving');
    globalThis.setTimeout(() => removeToast(toast), LEAVE_DURATION);
  }

  function scheduleDismiss(toast, delay) {
    globalThis.clearTimeout(toast._dismissTimer);
    toast._expiresAt = Date.now() + delay;
    toast._dismissTimer = globalThis.setTimeout(() => dismissToast(toast), delay);
  }

  function show(message, kind = 'success', { duration = TOAST_DURATIONS[kind] ?? 3500 } = {}) {
    while (active.size >= MAX_TOASTS) {
      const oldest = active.values().next().value;
      removeToast(oldest);
    }

    const toast = globalThis.document.createElement('div');
    toast.className = `toast toast--${kind}`;
    toast.dataset.kind = kind;

    const icon = globalThis.document.createElement('span');
    icon.className = 'toast-icon';
    icon.append(createIcon(TOAST_ICONS[kind] ?? TOAST_ICONS.info));

    const text = globalThis.document.createElement('p');
    text.className = 'toast-message';
    text.textContent = message;

    const close = globalThis.document.createElement('button');
    close.type = 'button';
    close.className = 'toast-close';
    close.setAttribute('aria-label', 'Dismiss notification');
    close.append(createIcon(CLOSE_ICON));
    close.addEventListener('click', () => dismissToast(toast));

    const progress = globalThis.document.createElement('span');
    progress.className = 'toast-progress';
    progress.style.animationDuration = `${duration}ms`;

    toast._progress = progress;
    toast.append(icon, text, close, progress);
    host.append(toast);
    active.add(toast);
    scheduleDismiss(toast, duration);

    toast.addEventListener('mouseenter', () => {
      globalThis.clearTimeout(toast._dismissTimer);
      toast._progress.style.animationPlayState = 'paused';
    });
    toast.addEventListener('mouseleave', () => {
      const remaining = toast._expiresAt - Date.now();
      scheduleDismiss(toast, Math.max(600, remaining));
      toast._progress.style.animationPlayState = 'running';
    });

    globalThis.requestAnimationFrame(() => {
      toast.classList.add('is-visible');
    });

    return {
      dismiss: () => dismissToast(toast),
    };
  }

  return {
    show,
    success: (message, options) => show(message, 'success', options),
    error: (message, options) => show(message, 'error', options),
    info: (message, options) => show(message, 'info', options),
    warning: (message, options) => show(message, 'warning', options),
  };
}

export function createConfirmDialog({
  title = 'Please confirm',
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  confirmClass = 'primary-button',
  cancelClass = 'action-button',
} = {}) {
  const dialog = globalThis.document.createElement('dialog');
  dialog.className = 'confirm-dialog';

  const heading = globalThis.document.createElement('h3');
  heading.textContent = title;
  const message = globalThis.document.createElement('p');
  const actions = globalThis.document.createElement('div');
  actions.className = 'confirm-dialog-actions';

  const cancel = globalThis.document.createElement('button');
  cancel.type = 'button';
  cancel.className = cancelClass;
  cancel.textContent = cancelLabel;
  const confirm = globalThis.document.createElement('button');
  confirm.type = 'button';
  confirm.className = confirmClass;
  confirm.textContent = confirmLabel;

  actions.append(cancel, confirm);
  dialog.append(heading, message, actions);
  globalThis.document.body.append(dialog);

  let pendingResolve = null;

  function settle(result) {
    if (pendingResolve === null) {
      return;
    }
    const resolve = pendingResolve;
    pendingResolve = null;
    dialog.close();
    resolve(result);
  }

  cancel.addEventListener('click', () => settle(false));
  confirm.addEventListener('click', () => settle(true));
  dialog.addEventListener('cancel', (event) => {
    event.preventDefault();
    settle(false);
  });

  return function confirmAction(messageText) {
    return new Promise((resolve) => {
      pendingResolve = resolve;
      message.textContent = messageText;
      dialog.showModal();
    });
  };
}
