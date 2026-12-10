/** City balance: urban clock window, action costs and tuning coefficients. */

export const CITY_ACTION_MINUTES = Object.freeze({
  explore: 60,
  infiltrateSearch: 120,
  infiltrateDossier: 90,
  adventureChoice: 30,
  plantSeed: 120,
  conquer: 180,
  directive: 60,
} as const);

export const CITY_COST = Object.freeze({
  plantSeed: Object.freeze({ mana: 2, energy: 1, gold: 30n, materials: 2 }),
  conquer: Object.freeze({ mana: 3, energy: 2, gold: 100n }),
} as const);

export const CITY_DIRECTIVES = Object.freeze([
  {
    id: 'invest-services',
    label: 'Invest in city services',
    gold: 40n,
    mana: 0,
    stabilityDelta: 8,
    legitimacyDelta: 5,
    resistanceDelta: 0,
    chaosBpDelta: 0,
  },
  {
    id: 'appease-institutions',
    label: 'Appease the institutions',
    gold: 20n,
    mana: 0,
    stabilityDelta: 0,
    legitimacyDelta: 4,
    resistanceDelta: -8,
    chaosBpDelta: 0,
  },
  {
    id: 'tighten-magic-control',
    label: 'Tighten magical control',
    gold: 0n,
    mana: 2,
    stabilityDelta: 0,
    legitimacyDelta: 0,
    resistanceDelta: 5,
    chaosBpDelta: 500,
  },
] as const);

export type CityDirectiveId = (typeof CITY_DIRECTIVES)[number]['id'];

export const CITY_GUARD_FINE_BASE = 20;

export const CITY_EVENT_COOLDOWN_DAYS = 1;

export const CITY_INFAMY_PLANT_SEED = 3;
export const CITY_INFAMY_GUARD_SANCTION = 5;
export const CITY_INFAMY_GUARD_ESCAPE = 3;
export const CITY_INFAMY_THEFT_SUCCESS = 2;
export const CITY_INFAMY_THEFT_FAILURE = 8;
