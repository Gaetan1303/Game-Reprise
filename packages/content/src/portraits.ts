import { soulPaths } from './soul.js';

export interface PortraitDef {
  id: string;
  title: string;
  url: string;
}

export const portraits: readonly PortraitDef[] = soulPaths.map(path => ({
  id: path.id,
  title: path.title,
  url: heroClassArtwork(path.id),
}));

export function heroClassArtwork(id: string): string {
  return `/images/descendant/heritage/${id}.webp`;
}

export function portraitById(id: string): PortraitDef | undefined {
  return portraits.find((portrait) => portrait.id === id);
}
