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
  for (const status of statuses) {
    const remaining = status.remainingLordTurns === undefined
      ? `${status.remainingTicks} ticks`
      : `${status.remainingLordTurns} tours du héros`;
    row.append(createElement('span', 'raid-status', `${status.id} · ${remaining}`));
  }
  return row;
}
