import { pending } from '../workforce/orders.js';
import type { GameState } from '../state/types.js';
import type { AmenityDto, AmenityDetailDto } from '../../../../../packages/contracts/src/rooms.js';
import { AMENITY_DEFINITIONS, MAX_SPELL_RANK, SPELL_UPGRADE_COST } from '../state/definitions.js';
import { makeDungeonAction } from './actions.js';
import { spells } from '../../../../../packages/content/src/index.js';
import { sanctuaryReason } from '../soul/access.js';
import { classicSpellPreparation } from '../soul/powerRules.js';
import { spellRankFor } from '../systems/hero.js';

export function amenitiesDto(state: Pick<GameState, 'builtAmenities' | 'dungeon'>): AmenityDto[] {
  return AMENITY_DEFINITIONS.map((amenity) => {
    const built = state.builtAmenities.has(amenity.id);
    const locked = 'locked' in amenity && amenity.locked === true;
    const cost = 'cost' in amenity ? amenity.cost : undefined;
    const enabled = built || (!pending(state, amenity.id) && !locked && cost !== undefined && state.dungeon.gold >= cost);
    const actionId = built ? 'enter-amenity' : 'build-amenity';
    const reason = pending(state, amenity.id) ? 'Chantier en attente.' : locked
      ? 'Complete the related mission to unlock this room.'
      : cost !== undefined && state.dungeon.gold < cost
        ? 'Not enough Gold.'
        : '';
    return {
      id: amenity.id,
      title: amenity.title,
      description: amenity.description,
      image: amenity.image,
      built,
      ...(cost === undefined ? {} : { cost: cost.toString() }),
      action: makeDungeonAction(
        actionId,
        built ? 'Enter' : cost === undefined ? 'Locked' : `Build · ${cost} Gold`,
        enabled,
        reason,
        { amenityId: amenity.id },
      ),
    };
  });
}

export function amenityDetailDto(state: GameState): AmenityDetailDto {
  const amenity = AMENITY_DEFINITIONS.find((item) => item.id === state.activeAmenityId);
  if (amenity === undefined || !state.builtAmenities.has(amenity.id)) {
    throw new Error('Amenity not found.');
  }
  const sanctuary = sanctuaryReason(state);
  return {
    id: amenity.id,
    title: amenity.title,
    description: amenity.description,
    image: amenity.image,
    ...(amenity.id !== 'player-quarters'
      ? {}
      : {
          sanctuaryAction: makeDungeonAction('open-sanctuary', 'Ouvrir le Sanctuaire', !sanctuary, sanctuary ?? ''),
          spellbook: spells.map((spell) => {
            const known = state.knownSpellIds.has(spell.id);
            const prepared = state.preparedSpellIds.has(spell.id);
            const rank = spellRankFor(state, spell.id);
            const { reason } = classicSpellPreparation(state, spell.id);
            const upgradeEnabled =
              known &&
              rank < MAX_SPELL_RANK &&
              state.player.level >= spell.requiredLevel &&
              state.dungeon.gold >= SPELL_UPGRADE_COST;
            return {
              id: spell.id,
              title: spell.title,
              image: spell.image,
              known,
              prepared,
              rank,
              maxRank: MAX_SPELL_RANK,
              requiredLevel: spell.requiredLevel,
              action: makeDungeonAction(
                'toggle-prepared-spell',
                !known ? 'Not Learned' : prepared ? 'Unprepare' : 'Prepare',
                !reason,
                reason ?? '',
                { spellId: spell.id },
              ),
              upgradeAction: makeDungeonAction(
                'upgrade-spell',
                rank >= MAX_SPELL_RANK
                  ? 'Rank Maximum'
                  : `Improve to Rank ${rank + 1} · ${SPELL_UPGRADE_COST} Gold`,
                upgradeEnabled,
                !known
                  ? 'Learn this spell first.'
                  : rank >= MAX_SPELL_RANK
                    ? 'This spell already reached its maximum rank.'
                    : state.player.level < spell.requiredLevel
                      ? `Requires level ${spell.requiredLevel}.`
                      : 'Not enough Gold.',
                { spellId: spell.id },
              ),
            };
          }),
        }),
  };
}
