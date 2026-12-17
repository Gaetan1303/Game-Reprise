import { soulPaths } from '../../../../../packages/content/src/soul.js';

export const ONBOARDING_STAGES = [
  'main-menu',
  'intro',
  'learning',
  'first-raid',
  'report',
  'reconstruction',
  'confirmation',
  'awakening',
  'identity',
  'origin',
  'first-awakening',
  'first-night',
  'dawn',
  'destiny',
  'day-one',
] as const;

export type OnboardingStage = (typeof ONBOARDING_STAGES)[number];

export const CHARACTER_ORIGIN_IDS = soulPaths.map((path) => path.id) as [string, ...string[]];
export type CharacterOriginId = (typeof soulPaths)[number]['id'];

export const APPEARANCE_PRESETS = {
  hair: ['white', 'black', 'silver', 'auburn'],
  eyes: ['violet', 'gold', 'gray', 'crimson'],
  complexion: ['pale', 'warm', 'ashen', 'deep'],
  style: ['marches', 'ritual', 'traveler', 'noble'],
} as const;

export interface PlayerAppearance {
  hair: string;
  eyes: string;
  complexion: string;
  style: string;
  scarVisible: boolean;
}

export function isOnboardingStage(value: unknown): value is OnboardingStage {
  return typeof value === 'string' && (ONBOARDING_STAGES as readonly string[]).includes(value);
}
