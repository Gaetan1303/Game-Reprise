import type { ActiveRaid } from '../state/types.js';
import { raiderStageAsset } from '../../../../../packages/lust/src/domination.js';
import { RAIDER_IMAGE } from '../state/definitions.js';

/**
 * Image de statut de la raider : son profil quand elle est calme, puis les
 * assets du dossier correspondant à son stade de lust (horny, edging, broken).
 */
export function raiderStatusImage(active: ActiveRaid, lust: number, maxLust: number): string {
  const resolved = raiderStageAsset({
    id: active.raid.raider.id ?? `${active.id}-raider-${active.raiderIndex + 1}`,
    classId: active.raiderProfileId,
    name: active.raid.raider.name ?? `Raider ${active.raiderIndex + 1}`,
    lust,
    maxLust,
  });
  return resolved.stage === 'calm'
    ? active.raid.raider.image ?? RAIDER_IMAGE
    : resolved.url;
}
