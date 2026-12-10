import { createElement, createHeading } from '../ui/dom.js';

export function renderRaidResult(raid) {
  const escapes = raid.events.filter(event => event.type === 'RAID_ESCAPED' && event.payload?.goldStolen !== undefined);
  const freed = raid.events.filter(event => event.type === 'RAIDER_FREED_CAPTIVE');
  const defeat = escapes.length > 0;
  const section = createElement('section', 'game-section raid-result ' + (defeat ? 'is-defeat' : 'is-victory'));
  section.append(createHeading(defeat ? 'Defeat' : 'Victory', 'Night raid · Day ' + raid.day));
  const card = createElement('article', 'info-card');
  card.append(createElement('h3', undefined, defeat ? 'The vault was breached' : 'Your dungeon held'),
    createElement('p', undefined, raid.report.defeated + ' defeated · ' + raid.report.captured + ' captured'));
  if (defeat) {
    card.append(createElement('h4', undefined, 'Loot taken'),
      createElement('p', undefined, raid.report.goldStolen + ' Gold stolen'));
    const loot = createElement('ul');
    for (const { payload } of escapes) {
      loot.append(createElement('li', undefined, payload.raiderName + ' · ' + payload.goldStolen + ' Gold'));
    }
    for (const { payload } of freed) {
      loot.append(createElement('li', undefined, payload.raiderName + ' freed ' + payload.slaveName));
    }
    card.append(loot);
  }
  section.append(card);
  return section;
}
