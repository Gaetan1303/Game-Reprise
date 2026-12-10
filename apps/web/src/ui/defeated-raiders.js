import { createElement, createArtwork } from './dom.js';

export function createDefeatedRaiderList(raiders, emptyMessage = 'No raiders have been defeated yet.') {
  const defeated = raiders.filter((raider) => raider.status === 'defeat');
  if (defeated.length === 0) {
    return createElement('p', 'room-meta', emptyMessage);
  }
  const list = createElement('ul', 'defeated-raider-list');
  for (const raider of defeated) {
    const row = createElement('li', 'defeated-raider');
    row.append(createArtwork(
      raider.image,
      `${raider.name} defeated`,
      'defeated-raider-image',
      '/images/icons/captured_icon.webp',
    ));
    const details = createElement('div');
    details.append(createElement('strong', undefined, raider.name));
    details.append(createElement('span', 'defeat-status', 'DEFEAT'));
    const resolution = raider.captureMethod === 'kiss'
      ? 'Kissed'
      : raider.captureMethod === 'enslave'
        ? raider.capturedRoomId === null
          ? 'Enslaved · no free room'
          : `Enslaved · assigned to ${raider.capturedRoomId}`
        : 'Defeated';
    details.append(createElement(
      'p',
      undefined,
      `${resolution} · +${raider.goldReward} Gold · +${raider.experienceReward} XP`,
    ));
    row.append(details);
    list.append(row);
  }
  return list;
}
