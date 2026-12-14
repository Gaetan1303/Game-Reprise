/**
 * Encyclopédie : codex du joueur.
 *
 * Ce fichier est une source interne de conception : il n'est jamais envoyé tel
 * quel au frontend. L'API filtre chaque entrée selon la progression réelle du
 * joueur (voir `apps/api/src/game/encyclopedia/`) et ne projette que les
 * champs connus. Une entrée dont le niveau de connaissance est 0 reste
 * totalement invisible (pas de titre, pas de compteur, pas d'ombre).
 *
 * Règles de rédaction :
 * - ne présenter comme établi que ce que le contenu existant établit ;
 * - une information de rumeur est signalée comme telle dans son texte ;
 * - ne pas inventer de contenu pour combler les trous.
 */

export type EncyclopediaCategoryId =
  | 'world'
  | 'factions'
  | 'creatures'
  | 'characters'
  | 'places'
  | 'gameplay'
  | 'glossary';

export const ENCYCLOPEDIA_CATEGORIES: readonly EncyclopediaCategoryId[] = [
  'world',
  'factions',
  'creatures',
  'characters',
  'places',
  'gameplay',
  'glossary',
];

export const ENCYCLOPEDIA_CATEGORY_LABELS: Readonly<
  Record<EncyclopediaCategoryId, string>
> = {
  world: 'Understanding the World',
  factions: 'Factions',
  creatures: 'Creatures',
  characters: 'Characters',
  places: 'Places',
  gameplay: 'Game Help',
  glossary: 'Glossary',
};

/** Niveau de connaissance : 1 découvert, 2 partiel, 3 documenté, 4 approfondi. */
export type EncyclopediaKnowledgeLevel = 1 | 2 | 3 | 4;

export type EncyclopediaCondition =
  | { kind: 'always' }
  | { kind: 'flag'; flag: string }
  | { kind: 'anyFlag'; flags: readonly string[] }
  | { kind: 'spell'; spellId: string }
  | { kind: 'building'; buildingId: string; minLevel?: number }
  | { kind: 'amenity'; amenityId: string }
  | { kind: 'rank'; minRank: number }
  | { kind: 'soulMilestone'; milestone: string }
  | { kind: 'cityDossier'; targetId: string }
  | { kind: 'townVisited'; locationId: string }
  | { kind: 'monsterPlaced'; monsterId: string }
  | { kind: 'monsterEvolution'; evolutionId: string }
  | { kind: 'raidFought' }
  | { kind: 'raiderClassSeen'; classId: string }
  | { kind: 'any'; conditions: readonly EncyclopediaCondition[] }
  | { kind: 'all'; conditions: readonly EncyclopediaCondition[] };

export interface EncyclopediaFact {
  label: string;
  value: string;
}

export interface EncyclopediaSection {
  heading: string;
  paragraphs: readonly string[];
  /** Termes du glossaire référencés ; filtrés à la projection. */
  links?: readonly string[];
}

/** Un palier de connaissance : atteint lorsque sa condition est satisfaite. */
export interface EncyclopediaLevelDef {
  condition: EncyclopediaCondition;
  facts?: readonly EncyclopediaFact[];
  sections?: readonly EncyclopediaSection[];
}

export interface EncyclopediaEntryDef {
  /** Identifiant stable, utilisé par la sauvegarde et les liens internes. */
  id: string;
  category: EncyclopediaCategoryId;
  title: string;
  /** Illustration optionnelle (chemin public d'image du jeu). */
  emblem?: string;
  /** Paliers cumulatifs ; l'indice i décrit le niveau i+1. */
  levels: readonly EncyclopediaLevelDef[];
}

const CONDITION_KINDS: readonly EncyclopediaCondition['kind'][] = [
  'always',
  'flag',
  'anyFlag',
  'spell',
  'building',
  'amenity',
  'rank',
  'soulMilestone',
  'cityDossier',
  'townVisited',
  'monsterPlaced',
  'monsterEvolution',
  'raidFought',
  'raiderClassSeen',
  'any',
  'all',
];

export function isEncyclopediaCondition(value: unknown): value is EncyclopediaCondition {
  if (typeof value !== 'object' || value === null) return false;
  const record = value as Record<string, unknown>;
  if (typeof record.kind !== 'string' || !CONDITION_KINDS.includes(record.kind as EncyclopediaCondition['kind'])) {
    return false;
  }
  if (record.kind === 'any' || record.kind === 'all') {
    return Array.isArray(record.conditions) && record.conditions.every(isEncyclopediaCondition);
  }
  if (record.kind === 'anyFlag') {
    return Array.isArray(record.flags) && record.flags.every((flag) => typeof flag === 'string');
  }
  if (record.kind === 'always' || record.kind === 'raidFought') return true;
  if (record.kind === 'rank') return isPositiveInteger(record.minRank);
  return typeof record[conditionKeyFor(record.kind as EncyclopediaCondition['kind'])] === 'string';
}

function isPositiveInteger(value: unknown): boolean {
  return typeof value === 'number' && Number.isInteger(value) && value > 0;
}

function conditionKeyFor(kind: EncyclopediaCondition['kind']): string {
  switch (kind as string) {
    case 'flag': return 'flag';
    case 'spell': return 'spellId';
    case 'building': return 'buildingId';
    case 'amenity': return 'amenityId';
    case 'rank': return 'minRank';
    case 'soulMilestone': return 'milestone';
    case 'cityDossier': return 'targetId';
    case 'townVisited': return 'locationId';
    case 'monsterPlaced': return 'monsterId';
    case 'monsterEvolution': return 'evolutionId';
    case 'raiderClassSeen': return 'classId';
    default: return '';
  }
}

const flagPrologueSeen: EncyclopediaCondition = {
  kind: 'any',
  conditions: [
    { kind: 'flag', flag: 'PROLOGUE_STARTED' },
    { kind: 'flag', flag: 'PROLOGUE_DONE' },
    { kind: 'flag', flag: 'TUTORIAL_SKIPPED' },
  ],
};

const flagPrologueReport: EncyclopediaCondition = {
  kind: 'any',
  conditions: [
    { kind: 'flag', flag: 'SEEN_prologue-report' },
    { kind: 'flag', flag: 'FLAG_KAEL_TAKEN' },
    { kind: 'flag', flag: 'PROLOGUE_DONE' },
    { kind: 'flag', flag: 'TUTORIAL_SKIPPED' },
  ],
};

const flagKaelTaken: EncyclopediaCondition = { kind: 'flag', flag: 'FLAG_KAEL_TAKEN' };

export const ENCYCLOPEDIA_ENTRIES: readonly EncyclopediaEntryDef[] = Object.freeze([
  // ── A. Comprendre le monde ────────────────────────────────────────────────
  {
    id: 'world-helliyard',
    category: 'world',
    title: 'Helliyard',
    levels: [
      {
        condition: { kind: 'always' },
        facts: [{ label: 'Location', value: 'La Brèche-Sèche' }],
        sections: [
          {
            heading: 'The Dungeon',
            paragraphs: [
              'Helliyard is the dungeon bound to your lordship. Its halls are organized on floors, each room paid for in Gold and kept alive by upkeep collected every End Day.',
              'The Nexus anchors your presence here: you act through projections, traps and creatures rather than through a body of your own.',
            ],
            links: ['glossary-nexus', 'help-domain'],
          },
        ],
      },
    ],
  },
  {
    id: 'world-the-breach',
    category: 'world',
    title: 'La Brèche-Sèche',
    levels: [
      {
        condition: flagPrologueSeen,
        sections: [
          {
            heading: 'The Region',
            paragraphs: [
              'The dry hollow that shelters Helliyard. Kael describes it as the heart of your remaining domain: modest reserves, a working Nexus, and enough cover to keep watchful eyes away.',
            ],
            links: ['world-helliyard'],
          },
        ],
      },
    ],
  },
  {
    id: 'world-raiders',
    category: 'world',
    title: 'Raiders',
    levels: [
      {
        condition: { kind: 'raidFought' },
        sections: [
          {
            heading: 'Night Invasions',
            paragraphs: [
              'Armed adventurers who descend into the dungeon once night falls, drawn by its wealth. They come classed and equipped: hunters, warriors, sorcerers, priests and worse.',
              'Their reports and belongings can be studied after each raid, and captured survivors have their uses.',
            ],
            links: ['help-raids', 'help-combat'],
          },
        ],
      },
    ],
  },

  // ── B. Factions ───────────────────────────────────────────────────────────
  {
    id: 'faction-adventurers-guild',
    category: 'factions',
    title: "Adventurers' Guild",
    levels: [
      {
        condition: { kind: 'townVisited', locationId: 'adventurers-guild' },
        facts: [{ label: 'Territory', value: 'The Town — meeting hall and quest board' }],
        sections: [
          {
            heading: 'Known Activities',
            paragraphs: [
              'The Guild organizes the adventurers who raid dungeons like yours. Its hall posts quests and registers the adventurers looking for work.',
            ],
            links: ['place-adventurers-guild'],
          },
        ],
      },
    ],
  },
  {
    id: 'faction-veiled-hand',
    category: 'factions',
    title: 'The Veiled Hand',
    levels: [
      {
        condition: { kind: 'cityDossier', targetId: 'enemy-veiled-hand' },
        facts: [{ label: 'Disposition', value: 'Rival syndicate' }],
        sections: [
          {
            heading: 'What Is Known',
            paragraphs: [
              'A quiet crew of fence-ringers and informants who have started muscling into your supply lines. Everything beyond that is rumour.',
            ],
            links: ['world-the-breach'],
          },
        ],
      },
    ],
  },
  {
    id: 'faction-ouroboros',
    category: 'factions',
    title: 'Ouroboros',
    levels: [
      {
        condition: flagPrologueSeen,
        sections: [
          {
            heading: 'A Warning, Not a Certainty',
            paragraphs: [
              'Kael warns that Ouroboros runs radars capable of piercing the dungeon\u2019s jamming if the Threat gauge climbs too high. Nothing else about them is confirmed.',
            ],
            links: ['glossary-threat'],
          },
        ],
      },
    ],
  },

  // ── C. Créatures ─────────────────────────────────────────────────────────
  ...creatureEntry(
    'creature-slime',
    'Slime',
    '/images/creatures/slime/basic_slime/profile.webp',
    'A shapeless mass that absorbs punishment and oozes back. Essence family.',
    'Slimes evolve into heavier or more specialised masses, such as the Big Slime or the Toxic Slime.',
  ),
  ...creatureEntry(
    'creature-goblin-guard',
    'Goblin Guard',
    '/images/creatures/goblin/basic_goblin/profile.webp',
    'A scrappy humanoid defender. Transfuge family.',
    'Goblins develop into tougher strains such as the Goblin Brute.',
  ),
  ...creatureEntry(
    'creature-stone-sentinel',
    'Stone Sentinel',
    '/images/creatures/stonesentinel/stonesentinel/profile.webp',
    'A living statue built to hold a corridor. Essence family.',
    'Sentinels can be reforged into heavier forms such as the Obsidian Sentinel.',
  ),
  ...creatureEntry(
    'creature-wizard',
    'Wizard',
    '/images/creatures/wizard/basic_wizard/profile.webp',
    'A spellcaster who bends the fight from the second rank. Essence family.',
    'Wizards refine into focused disciplines such as the Control Wizard or the Summoner Wizard.',
  ),
  ...creatureEntry(
    'creature-spider',
    'Spider',
    '/images/creatures/spider/basic_spider/profile.webp',
    'A skittering predator that harasses intruders. Transfuge family.',
    'Spider broods mature into queens and weavers such as the Spider Queen.',
  ),
  ...creatureEntry(
    'creature-tentacle-horror',
    'Tentacle Horror',
    '/images/creatures/flagelleurmental/flagelleur/profile.webp',
    'A writhing horror of grasping limbs. Esprit family.',
    'Horror strains fan out into cultist shapes such as the Cultist Chtullu.',
  ),
  ...creatureEntry(
    'creature-incubus',
    'Incubus',
    '/images/creatures/incubus/incubus/profile.webp',
    'A demon that feeds on desire as readily as on blood. Esprit family.',
    'Incubi can ascend toward ruling forms such as the Incubus Lord.',
  ),

  // ── D. Personnages ────────────────────────────────────────────────────────
  {
    id: 'character-kael',
    category: 'characters',
    title: 'Kael',
    levels: [
      {
        condition: flagPrologueSeen,
        sections: [
          {
            heading: 'Mentor of the Awakening',
            paragraphs: [
              'The voice that guided your first hours after the ritual. Kael speaks of your lineage as hunted, and of Malakor as the one who must keep believing it extinct.',
            ],
            links: ['glossary-nexus'],
          },
        ],
      },
      {
        condition: flagKaelTaken,
        sections: [
          {
            heading: 'Taken',
            paragraphs: [
              'Kael was taken by a shadow that spoke your name as it left. Sœur Sylas swore to recover what belongs to the household.',
            ],
          },
        ],
      },
    ],
  },
  {
    id: 'character-sister-sylas',
    category: 'characters',
    title: 'Sœur Sylas',
    levels: [
      {
        condition: flagPrologueReport,
        sections: [
          {
            heading: 'Keeper of the Household',
            paragraphs: [
              'She took over the nightly debriefs after the first raid, examining what the intruders carried. It was she who noticed the map drawn in Kuro-Eden ink.',
            ],
            links: ['glossary-scar'],
          },
        ],
      },
    ],
  },
  {
    id: 'character-isolde',
    category: 'characters',
    title: 'Isolde',
    levels: [
      {
        condition: { kind: 'cityDossier', targetId: 'isolde' },
        facts: [{ label: 'Role', value: 'Physician of the Low Quarter' }],
        sections: [
          {
            heading: 'What Is Known',
            paragraphs: [
              'A composed healer who treats the poor near the old chapel. Sharp-eyed, unhurried, and hard to shock.',
            ],
          },
        ],
      },
    ],
  },
  {
    id: 'character-mira',
    category: 'characters',
    title: 'Mira',
    levels: [
      {
        condition: { kind: 'always' },
        facts: [{ label: 'Role', value: 'Household slave — performer' }],
        sections: [
          {
            heading: 'Household',
            paragraphs: [
              'A trained performer already serving the dungeon. Her stats, skills and assignments are managed from the Slave Rooms.',
            ],
            links: ['help-slaves'],
          },
        ],
      },
    ],
  },
  {
    id: 'character-sera',
    category: 'characters',
    title: 'Sera',
    levels: [
      {
        condition: { kind: 'always' },
        facts: [{ label: 'Role', value: 'Household slave — devout' }],
        sections: [
          {
            heading: 'Household',
            paragraphs: [
              'A devout presence among your residents. Her stats, skills and assignments are managed from the Slave Rooms.',
            ],
            links: ['help-slaves'],
          },
        ],
      },
    ],
  },
  {
    id: 'character-nina',
    category: 'characters',
    title: 'Nina',
    levels: [
      {
        condition: { kind: 'townVisited', locationId: 'slave-market' },
        facts: [{ label: 'Role', value: 'Seen at the Slave Market' }],
        sections: [
          {
            heading: 'What Is Known',
            paragraphs: [
              'One of the slaves offered for sale at the market. Only purchasing her reveals more.',
            ],
            links: ['place-slave-market'],
          },
        ],
      },
    ],
  },
  {
    id: 'character-luna',
    category: 'characters',
    title: 'Luna',
    levels: [
      {
        condition: { kind: 'townVisited', locationId: 'slave-market' },
        facts: [{ label: 'Role', value: 'Seen at the Slave Market' }],
        sections: [
          {
            heading: 'What Is Known',
            paragraphs: [
              'One of the slaves offered for sale at the market. Only purchasing her reveals more.',
            ],
            links: ['place-slave-market'],
          },
        ],
      },
    ],
  },

  // ── E. Lieux ──────────────────────────────────────────────────────────────
  {
    id: 'place-dungeon-floors',
    category: 'places',
    title: 'The Floors',
    levels: [
      {
        condition: { kind: 'always' },
        sections: [
          {
            heading: 'Below La Brèche-Sèche',
            paragraphs: [
              'Helliyard spreads across several floors. New floors are unlocked as your Rank rises, and each holds rooms you arrange from the Dungeon Manager.',
            ],
            links: ['world-helliyard', 'help-domain'],
          },
        ],
      },
    ],
  },
  ...townPlaceEntry(
    'place-slave-market',
    'Slave Market',
    'Meet the market manager and see the slaves and classes available today.',
    ['character-nina', 'character-luna', 'help-slaves'],
  ),
  ...townPlaceEntry(
    'place-treasure-shop',
    'Treasure Shop',
    'Browse the treasures brought in by traders and adventurers — and the wares kept behind the counter, such as Mana Phials.',
    ['help-resources'],
  ),
  ...townPlaceEntry(
    'place-arcane-emporium',
    'Arcane Emporium',
    'Explore the magical books and wares lining the shelves, spells among them.',
    ['help-combat'],
  ),
  ...townPlaceEntry(
    'place-adventurers-guild',
    "Adventurers' Guild",
    'Visit the meeting hall and check the adventurers and quest board.',
    ['faction-adventurers-guild'],
  ),
  {
    id: 'place-dragonscale-forge',
    category: 'places',
    title: 'Dragonscale Forge',
    levels: [
      {
        condition: { kind: 'rank', minRank: 100 },
        sections: [
          {
            heading: 'The Forge',
            paragraphs: [
              'A workshop where equipment can be crafted and improved once unlocked. The town keeps its doors shut until you have earned the standing.',
            ],
            links: ['help-buildings'],
          },
        ],
      },
    ],
  },

  // ── F. Aide de jeu ────────────────────────────────────────────────────────
  {
    id: 'help-raids',
    category: 'gameplay',
    title: 'Raids',
    levels: [
      {
        condition: { kind: 'always' },
        sections: [
          {
            heading: 'The Nightly Assault',
            paragraphs: [
              'Each End Day is followed by a night raid. Raiders descend floor by floor; your traps and creatures answer in room order, and you intervene through the Nexus with spells and orders.',
              'Between raider waves you reposition, cast, and resolve battles turn by turn. The raid ends when every raider is dealt with or the dungeon falls.',
            ],
            links: ['help-combat', 'glossary-threat'],
          },
        ],
      },
    ],
  },
  {
    id: 'help-domain',
    category: 'gameplay',
    title: 'Managing the Domain',
    levels: [
      {
        condition: { kind: 'always' },
        sections: [
          {
            heading: 'Rooms, Floors and Upkeep',
            paragraphs: [
              'The Dungeon Manager builds and arranges floors, places traps and monsters, and manages their room actions. Every room and building charges upkeep each End Day — check the forecast before closing the day.',
              'Amenities such as the Training Hall or the Bathhouse are built from the Amenities page and grant lasting benefits.',
            ],
            links: ['help-resources', 'help-raids'],
          },
        ],
      },
    ],
  },
  {
    id: 'help-resources',
    category: 'gameplay',
    title: 'Resources',
    levels: [
      {
        condition: { kind: 'always' },
        facts: [
          { label: 'Gold', value: 'Currency for rooms, amenities, slaves, spells and crafting.' },
          { label: 'Materials', value: 'Gathered by buildings, spent by the workshop; capped by storage.' },
          { label: 'LE', value: 'Earned from residents and scenes; fuels dungeon lord activities.' },
          { label: 'Energy', value: 'Spent on daily work; recovers overnight.' },
          { label: 'Mana', value: 'Channelled by the Nexus to cast spells during raids.' },
        ],
        sections: [
          {
            heading: 'Reading the Top Bar',
            paragraphs: [
              'Reputation tracks how far your notoriety has climbed toward its goal, Threat measures the attention your activity draws, and Rank gates floors and privileges.',
            ],
            links: ['glossary-reputation', 'glossary-threat', 'glossary-rank'],
          },
        ],
      },
    ],
  },
  {
    id: 'help-buildings',
    category: 'gameplay',
    title: 'Buildings & Workshop',
    levels: [
      {
        condition: { kind: 'always' },
        sections: [
          {
            heading: 'Production and Crafting',
            paragraphs: [
              'Buildings such as the Quarry, Storeroom, Guard Post and Bathhouse are raised and improved from the Buildings page. They produce materials and effects, each level raising their upkeep.',
              'The workshop converts Gold and Materials into equipment, either to equip directly or to stock as gifts.',
            ],
            links: ['help-domain', 'help-resources'],
          },
        ],
      },
    ],
  },
  {
    id: 'help-slaves',
    category: 'gameplay',
    title: 'Recruitment & Residents',
    levels: [
      {
        condition: { kind: 'always' },
        sections: [
          {
            heading: 'Managing the Household',
            paragraphs: [
              'Slaves are bought at the Slave Market and housed in Slave Rooms. Each has jobs, tasks, training and skills; their charm, obedience, corruption and fatigue drive their work and their scenes.',
              'A free room is required before any purchase goes through.',
            ],
            links: ['place-slave-market', 'help-resources'],
          },
        ],
      },
    ],
  },
  {
    id: 'help-combat',
    category: 'gameplay',
    title: 'Combat & Statistics',
    levels: [
      {
        condition: { kind: 'always' },
        sections: [
          {
            heading: 'Turns, Styles and Resistances',
            paragraphs: [
              'Combat is turn based. Actors act in initiative order; attacks come in physical, lust, arcane and control styles, each checked against its resistance.',
              'Creature stats (might, agility, wits, will, charm, presence) translate into damage, health, resistances and trap avoidance. Your spells are cast from the Nexus and cost Mana.',
            ],
            links: ['glossary-mana', 'glossary-lust', 'help-raids'],
          },
        ],
      },
    ],
  },
  {
    id: 'help-city',
    category: 'gameplay',
    title: 'The Town & Influence',
    levels: [
      {
        condition: { kind: 'always' },
        sections: [
          {
            heading: 'Visits and Consequences',
            paragraphs: [
              'The Town opens each day: markets, shops, the guild, and people worth talking to. Visits spend time, events have choices, and the city reacts to how you treat it across days.',
              'End Day resolves the economy, building production and upkeep, and the night raid.',
            ],
            links: ['help-resources', 'help-raids'],
          },
        ],
      },
    ],
  },

  // ── G. Glossaire ──────────────────────────────────────────────────────────
  ...glossaryEntry(
    'glossary-nexus',
    'Nexus',
    'The anchor of your existence as Dungeon Lord. Through it you project your will into the rooms, cast spells and command the defence.',
  ),
  ...glossaryEntry(
    'glossary-scar',
    'The Scar',
    'The mark you carry since the awakening. Sœur Sylas reports that it absorbs the residual essence of defeated intruders.',
    flagPrologueReport,
  ),
  ...glossaryEntry(
    'glossary-threat',
    'Threat',
    'The immediate attention your activity attracts. High threat invites heavier raids and closer scrutiny.',
  ),
  ...glossaryEntry(
    'glossary-reputation',
    'Reputation',
    'Your growing notoriety. Reaching the reputation goal advances your standing and Rank.',
  ),
  ...glossaryEntry(
    'glossary-rank',
    'Rank',
    'The formal recognition of your power. Rank gates floors, privileges and certain town locations.',
  ),
  ...glossaryEntry(
    'glossary-mana',
    'Mana',
    'The energy channelled by the Nexus to cast spells during raids. Stolen raider mana can replenish it.',
  ),
  ...glossaryEntry(
    'glossary-lust',
    'Lust',
    'One of the four combat styles. Lust attacks pressure the target\u2019s self-control instead of their health, and can end a fight through capture.',
  ),
  ...glossaryEntry(
    'glossary-le',
    'LE',
    'Luxury Energy earned through your residents. It fuels activities only the Dungeon Lord can perform.',
  ),
  ...glossaryEntry(
    'glossary-essence',
    'Essence',
    'The residual power left by defeated intruders. Your Scar absorbs it after a raid.',
    flagPrologueReport,
  ),
]);

function creatureEntry(
  id: string,
  title: string,
  emblem: string,
  baseDescription: string,
  deepDescription: string,
): EncyclopediaEntryDef[] {
  return [
    {
      id,
      category: 'creatures',
      title,
      emblem,
      levels: [
        {
          condition: { kind: 'monsterPlaced', monsterId: monsterIdFromCreatureId(id) },
          facts: [{ label: 'Observed behaviour', value: baseDescription }],
        },
        {
          condition: { kind: 'monsterEvolution', evolutionId: evolutionIdFromCreatureId(id) },
          sections: [
            {
              heading: 'Evolution observed',
              paragraphs: [deepDescription],
            },
          ],
        },
      ],
    },
  ];
}

function monsterIdFromCreatureId(id: string): string {
  const table: Record<string, string> = {
    'creature-slime': 'slime',
    'creature-goblin-guard': 'goblin-guard',
    'creature-stone-sentinel': 'stone-sentinel',
    'creature-wizard': 'wizard',
    'creature-spider': 'spider',
    'creature-tentacle-horror': 'tentacle-horror',
    'creature-incubus': 'incubus',
  };
  const monsterId = table[id];
  if (monsterId === undefined) throw new Error(`Unknown creature entry ${id}`);
  return monsterId;
}

function evolutionIdFromCreatureId(id: string): string {
  const table: Record<string, string> = {
    'creature-slime': 'big-slime',
    'creature-goblin-guard': 'goblin-brute',
    'creature-stone-sentinel': 'obsidian-sentinel',
    'creature-wizard': 'control-wizard',
    'creature-spider': 'spider-queen',
    'creature-tentacle-horror': 'cultist-cthulhu',
    'creature-incubus': 'incubus-lord',
  };
  const evolutionId = table[id];
  if (evolutionId === undefined) throw new Error(`Unknown creature evolution for ${id}`);
  return evolutionId;
}

function townPlaceEntry(
  id: string,
  title: string,
  description: string,
  links: readonly string[],
): EncyclopediaEntryDef[] {
  return [
    {
      id,
      category: 'places',
      title,
      levels: [
        {
          condition: { kind: 'townVisited', locationId: id.replace('place-', '') },
          sections: [
            {
              heading: 'What You Have Seen',
              paragraphs: [description],
            },
            ...(links.length > 0 ? [{ heading: 'See also', paragraphs: [], links }] : []),
          ],
        },
      ],
    },
  ];
}

function glossaryEntry(
  id: string,
  title: string,
  definition: string,
  condition: EncyclopediaCondition = { kind: 'always' },
): EncyclopediaEntryDef[] {
  return [
    {
      id,
      category: 'glossary',
      title,
      levels: [
        {
          condition,
          sections: [
            {
              heading: 'Definition',
              paragraphs: [definition],
            },
          ],
        },
      ],
    },
  ];
}

export function encyclopediaEntryById(id: string): EncyclopediaEntryDef | undefined {
  return ENCYCLOPEDIA_ENTRIES.find((entry) => entry.id === id);
}
