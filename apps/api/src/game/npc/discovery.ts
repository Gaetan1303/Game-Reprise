import { allNpcDefinitions, registerDiscoveredNpc } from '../../../../../packages/content/src/npcs.js';
import { discoverNpcAssets, npcPortrait } from './assets.js';
import { characterForNpcDefinition } from '../systems/characterCatalog.js';
import type { GameState } from '../state/types.js';
import type { Character } from '../../../../../packages/domain/src/models.js';

export function isDiscoveredNpcId(id: string): boolean {
  return /^asset-[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id);
}

/** Reconstitue les identités génériques déjà sauvegardées, même sans leurs fichiers visuels. */
export function restoreDiscoveredNpcDefinitions(characters: ReadonlyMap<string, Character>): void {
  for (const [key, character] of characters) {
    const id = character.originNpcId;
    if (id && isDiscoveredNpcId(id) && key === `npc-${id}`) registerDiscoveredNpc(id, character.identity.name);
  }
}

/** Actualisation idempotente appelée aux points d'entrée de jeu. */
export function syncDiscoveredNpcs(state: GameState, assetRoot?: string): void {
  discoverNpcAssets(assetRoot);
  restoreDiscoveredNpcDefinitions(state.dungeon.characters);
  for (const definition of allNpcDefinitions()) {
    if (!definition.assetDiscovered) continue;
    const id = `npc-${definition.id}`;
    let character = state.dungeon.characters.get(id);
    if (!character) {
      character = characterForNpcDefinition(definition, state.day);
      state.dungeon.characters.set(id, character);
    }
    if (!character.identity.portrait) {
      const portrait = npcPortrait(definition.id);
      if (portrait) {
        character.identity.portrait = portrait;
        character.identity.appearance.portrait = portrait;
      }
    }
    if (definition.id === 'marraine' && (state.tsunadeDebt?.chapter ?? 0) < 4) {
      delete state.surface.knownNpcs.marraine;
      continue;
    }
    if (state.surface.position === 'city' && state.surface.district === 'city-streets') {
      state.surface.knownNpcs[definition.id] = definition.id === 'tsunade' ? 'tavern' : 'city-streets';
    }
  }
}
