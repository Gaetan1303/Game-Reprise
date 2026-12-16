export interface PortraitDef {
  id: string;
  title: string;
  url: string;
}

export const portraits: readonly PortraitDef[] = [
  { id: 'warden', title: 'Warden', url: '/images/icons/knight_icon.webp' },
  { id: 'arcanist', title: 'Arcanist', url: '/images/icons/sorcerer_icon.webp' },
  { id: 'tactician', title: 'Tactician', url: '/images/icons/warrior_icon.webp' },
];

export function heroClassArtwork(id: string): string {
  return `/images/descendant/heritage/${id}.webp`;
}

export function portraitById(id: string): PortraitDef | undefined {
  return portraits.find((portrait) => portrait.id === id);
}
