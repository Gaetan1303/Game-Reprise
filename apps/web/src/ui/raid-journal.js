import { createElement, createArtwork } from './dom.js';

export function renderRaidJournal(eventsData, tactical) {
  const journal = createElement('details', tactical ? 'combat-log' : 'raid-journal raid-journal-drawer');
  journal.open = tactical;
  journal.append(createElement('summary', undefined, tactical ? 'Journal de combat' : 'Journal de rencontre'));
  const events = createElement('ol', 'raid-events');
  for (const event of eventsData) {
    const payload = event.payload;
    const eventCard = createElement('li', 'raid-event');
    if (typeof payload === 'object' && payload !== null && typeof payload.raiderImage === 'string') {
      eventCard.append(createArtwork(
        payload.raiderImage,
        typeof payload.raiderName === 'string' ? payload.raiderName : 'Current raider',
        'raid-event-image',
        '/images/descendant/mission/raider.webp',
      ));
    }
    const copy = createElement('div', 'raid-event-copy');
    copy.append(createElement(
      'strong',
      undefined,
      typeof payload === 'object' && payload !== null && typeof payload.raiderName === 'string'
        ? `${event.type.replaceAll('_', ' ')} · ${payload.raiderName}`
        : event.type.replaceAll('_', ' '),
    ));
    const details =
      typeof payload === 'object' && payload !== null
        ? Object.entries(payload)
            .filter(([key]) => !['raiderId', 'raiderName', 'raiderImage'].includes(key))
            .map(([key, value]) => `${key}: ${String(value)}`)
            .join(' · ')
        : '';
    if (details.length > 0) {
      copy.append(createElement('p', undefined, details));
    }
    eventCard.append(copy);
    events.append(eventCard);
  }
  journal.append(events);
  return journal;
}
