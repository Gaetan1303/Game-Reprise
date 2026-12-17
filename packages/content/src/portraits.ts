export interface PortraitDef {
  id: string;
  title: string;
  url: string;
}

export const portraits: readonly PortraitDef[] = [];

export function heroClassArtwork(id: string): string {
  return `/images/descendant/heritage/${id}.webp`;
}

export function portraitById(id: string): PortraitDef | undefined {
  return portraits.find((portrait) => portrait.id === id);
}
