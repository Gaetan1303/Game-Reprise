export type TrapFamily = 'mechanical' | 'alchemy' | 'monster' | 'physical' | 'magic' | 'lust';

/** Catalogue métier. Les tags visuels ne modifient jamais la résolution. */
export interface TrapDef {
  id: string;
  title: string;
  image: string;
  tags: string[];
  family: TrapFamily;
  visualTags: readonly string[];
  trigger: 'room_entry' | 'enemy_action';
  delayTicks: number;
  cooldownTicks: number;
  effect: 'damage' | 'slow' | 'stun' | 'lust';
  magnitude: number;
  durationTicks: number;
}

export const traps: readonly TrapDef[] = [
  {
    id: 'snare',
    title: 'Snare',
    image: '/images/traps/snare/pic.webp',
    tags: ['physical', 'entry'],
    family: 'physical',
    visualTags: ['snare'],
    trigger: 'room_entry',
    delayTicks: 0,
    cooldownTicks: 4,
    effect: 'damage',
    magnitude: 8,
    durationTicks: 0,
  },
  {
    id: 'dart-wall',
    title: 'Spike Ball',
    image: '/images/traps/ball/pic.webp',
    tags: ['ranged', 'entry'],
    family: 'mechanical',
    visualTags: ['ball'],
    trigger: 'room_entry',
    delayTicks: 0,
    cooldownTicks: 4,
    effect: 'damage',
    magnitude: 12,
    durationTicks: 0,
  },
  {
    id: 'crotch-bridge',
    title: 'Crotch Bridge',
    image: '/images/traps/crotch_bridge/pic.webp',
    tags: ['physical', 'entry'],
    family: 'lust',
    visualTags: ['crotch_bridge'],
    trigger: 'room_entry',
    delayTicks: 0,
    cooldownTicks: 4,
    effect: 'lust',
    magnitude: 12,
    durationTicks: 0,
  },
  {
    id: 'dart',
    title: 'Dart Trap',
    image: '/images/traps/dart/pic.webp',
    tags: ['ranged', 'entry'],
    family: 'mechanical',
    visualTags: ['dart'],
    trigger: 'room_entry',
    delayTicks: 1,
    cooldownTicks: 4,
    effect: 'damage',
    magnitude: 14,
    durationTicks: 0,
  },
  {
    id: 'fire-rune',
    title: 'Fire Rune',
    image: '/images/traps/magic_rune/fire/profile.webp',
    tags: ['arcane', 'control'],
    family: 'magic',
    visualTags: ['fire'],
    trigger: 'room_entry',
    delayTicks: 0,
    cooldownTicks: 5,
    effect: 'damage',
    magnitude: 18,
    durationTicks: 0,
  },
];
