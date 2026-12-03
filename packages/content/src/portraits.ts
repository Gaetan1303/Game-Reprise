export interface PortraitDef {
  id: string;
  title: string;
  url: string;
}

export const portraits: readonly PortraitDef[] = [
  { id: 'alchemist', title: 'Alchemist', url: '/images/classes/alchemist/average/0.webp' },
  { id: 'brawler', title: 'Brawler', url: '/images/classes/brawler/average/0.webp' },
  { id: 'dancer', title: 'Dancer', url: '/images/classes/dancer/average/0.webp' },
  { id: 'hunter', title: 'Hunter', url: '/images/classes/hunter/average/0.webp' },
  { id: 'knight', title: 'Knight', url: '/images/classes/knight/average/0.webp' },
  { id: 'priestess', title: 'Priestess', url: '/images/classes/priestess/average/0.webp' },
  { id: 'sorcerer', title: 'Sorcerer', url: '/images/classes/sorcerer/average/0.webp' },
  { id: 'thief', title: 'Thief', url: '/images/classes/thief/average/0.webp' },
  { id: 'warrior', title: 'Warrior', url: '/images/classes/warrior/average/0.webp' },
  { id: 'witch', title: 'Witch', url: '/images/classes/witch/average/0.webp' },
];

export function portraitById(id: string): PortraitDef | undefined {
  return portraits.find((portrait) => portrait.id === id);
}
