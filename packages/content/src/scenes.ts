export interface SceneRule {
  id: string;
  hook: 'room_enter' | 'trap_trigger' | 'monster_defeated' | 'slave_capture' | 'lust_capture';
  subjectTags: string[];
  roomTags: string[];
  chance: number;
  cooldownTicks: number;
  once: boolean;
  priority: number;
  policy: 'continue' | 'soft_pause';
  image: string;
  title?: string;
  description?: string;
}

export const scenes: readonly SceneRule[] = [
  {
    id: 'first-warning',
    hook: 'room_enter',
    subjectTags: ['raider'],
    roomTags: ['interior'],
    chance: 0.65,
    cooldownTicks: 0,
    once: true,
    priority: 20,
    policy: 'soft_pause',
    image: 'scene-warning',
    title: 'A Warning at the Entrance',
    description: 'The raider pauses at the threshold, sensing danger ahead.',
  },
  {
    id: 'snare-reaction',
    hook: 'trap_trigger',
    subjectTags: ['raider'],
    roomTags: ['guarded'],
    chance: 0.8,
    cooldownTicks: 3,
    once: false,
    priority: 15,
    policy: 'continue',
    image: 'scene-snare',
    title: 'The Trap Springs',
    description: 'The trap catches the raider off guard and its effect takes hold.',
  },
  {
    id: 'guard-falls',
    hook: 'monster_defeated',
    subjectTags: ['raider'],
    roomTags: ['guarded'],
    chance: 0.7,
    cooldownTicks: 0,
    once: true,
    priority: 10,
    policy: 'continue',
    image: 'scene-victory',
    title: 'The Guard Falls',
    description: 'The room falls quiet as the raider prepares to continue.',
  },
  {
    id: 'capture',
    hook: 'slave_capture',
    subjectTags: ['raider'],
    roomTags: ['service'],
    chance: 1,
    cooldownTicks: 0,
    once: true,
    priority: 30,
    policy: 'soft_pause',
    image: 'scene-capture',
    title: 'Raider Captured',
    description: 'The raid pauses while the capture is secured and awaits your decision.',
  },
  {
    id: 'lust-capture',
    hook: 'lust_capture',
    subjectTags: ['raider'],
    roomTags: [],
    chance: 1,
    cooldownTicks: 0,
    once: true,
    priority: 40,
    policy: 'soft_pause',
    image: 'scene-lust-capture',
    title: 'Lust Capture',
    description: 'The enchantment overwhelms the raider; the raid pauses as the capture is secured.',
  },
];
