import { createElement } from './dom.js';

export function renderRaidMeter({ label, value, max, kind }) {
  const meter = createElement('div', `raid-meter raid-meter-${kind}`);
  meter.append(createElement(
    'div',
    'raid-meter-label',
    `${label}: ${Math.max(0, Math.ceil(value))} / ${Math.ceil(max)}`,
  ));
  const progress = createElement('progress');
  progress.max = max;
  progress.value = value;
  progress.setAttribute('aria-label', `${label} ${value} of ${max}`);
  meter.append(progress);
  return meter;
}

export function renderRaidStatuses(statuses) {
  const row = createElement('div', 'raid-statuses');
  const icons = {
    horny: '/images/icons/Icons_40/lust/arousal_00001_.webp',
    'edge-deferred': '/images/icons/Icons_40/lust/arousal_00002_.webp',
    broken: '/images/icons/Icons_40/status/broken_00001_.webp',
  };
  for (const status of statuses) {
    const remaining = status.remainingLordTurns === undefined
      ? `${status.remainingTicks} ticks`
      : `${status.remainingLordTurns} tours du héros`;
    const badge = createElement('span', 'raid-status');
    if (icons[status.id]) {
      const icon = createElement('img', 'raid-status-icon');
      icon.src = icons[status.id];
      icon.alt = '';
      badge.append(icon);
    }
    const magnitude = status.magnitude == null ? '' : ` · ${status.magnitude}`;
    badge.append(createElement('span', undefined, `${status.id}${magnitude} · ${remaining}`));
    row.append(badge);
  }
  return row;
}
