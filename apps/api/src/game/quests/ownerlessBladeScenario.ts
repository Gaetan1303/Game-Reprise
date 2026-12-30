import type {
  Choice,
  ChoiceVisibility,
  Condition,
  Effect,
  Node,
  NodeKind,
  ScenarioDefinition,
  Scalar,
  SubgraphDefinition,
  Transition,
} from '../narrative/types.js';
import { OWNERLESS_BLADE_SCENARIO_ID } from './ownerlessBladeAccess.js';

const flag = (name: string): Condition => ({ op: 'predicate', id: 'ownerless-flag', args: { flag: name } });
const all = (...args: Condition[]): Condition => ({ op: 'all', args });
const any = (...args: Condition[]): Condition => ({ op: 'any', args });
const effect = (id: string, key: string, args: Record<string, Scalar> = {}): Effect => ({ id, key, args });
const discover = (
  flagName: string,
  fact: string,
  value: Scalar,
  options: { confirmed?: boolean; visibility?: 'public' | 'player' | 'private'; importance?: number; type?: string; subject?: string } = {},
): Effect => effect('ownerless-discover', `unique:ownerless:${flagName}`, {
  flag: flagName,
  fact,
  value,
  confirmed: options.confirmed ?? true,
  visibility: options.visibility ?? 'player',
  importance: options.importance ?? 2,
  type: options.type ?? 'indice',
  subject: options.subject ?? flagName,
});

const transition = (to: string, when?: Condition, effects?: Effect[]): Transition => ({
  to,
  ...(when ? { when } : {}),
  ...(effects ? { effects } : {}),
});

const choice = (
  id: string,
  label: string,
  to: string,
  options: {
    visibleWhen?: Condition;
    enabledWhen?: Condition;
    visibility?: ChoiceVisibility;
    effects?: Effect[];
    minutes?: number;
  } = {},
): Choice => ({
  id,
  label,
  visibility: options.visibility ?? 'explicit',
  ...(options.visibleWhen ? { visibleWhen: options.visibleWhen } : {}),
  ...(options.enabledWhen ? { enabledWhen: options.enabledWhen } : {}),
  transition: transition(to, undefined, options.effects),
  ...(options.minutes !== undefined ? { minutes: options.minutes } : {}),
});

const node = (
  id: string,
  kind: NodeKind,
  transitions: Transition[],
  extra: { choices?: Choice[]; presentation?: string; config?: Record<string, unknown> } = {},
): Node => ({ id, kind, transitions, ...extra });

const subgraph = (id: string, graphId: string, returnTo: string): Node =>
  node(id, 'subgraph', [transition(returnTo)], { config: { graphId } });

const ending = (id: string, status: 'completed' | 'failed' | 'abandoned' = 'completed'): Node =>
  node(id, 'ending', [], { config: { status } });

const oathReady = all(flag('OWNERLESS_BLADE_EXAMINED'), flag('OWNERLESS_OATH_FORGE'));
const councilReady = all(
  oathReady,
  any(flag('OWNERLESS_FAMILIES_POWER'), flag('OWNERLESS_CLANS_POWER'), flag('OWNERLESS_ORDERS_POWER')),
  flag('OWNERLESS_KAEDE_ALLIANCE'),
);
const peaceReady = all(flag('OWNERLESS_KAEDE_ALLIANCE'), flag('OWNERLESS_NETWORK_CONFIRMED'), flag('OWNERLESS_PEACE_PREPARE'));
const blackReady = all(flag('OWNERLESS_BLACK_CONTACT'), flag('OWNERLESS_BLACK_TRIAL'), flag('OWNERLESS_COVER'));
const warReady = all(
  any(flag('OWNERLESS_FAMILIES_POWER'), flag('OWNERLESS_CLANS_POWER')),
  flag('OWNERLESS_FORCE_ASSESSMENT'),
  flag('OWNERLESS_RIVALRY_EXPLOITED'),
);
const silenceVisible = all(flag('OWNERLESS_NETWORK_CONFIRMED'), flag('OWNERLESS_ROYAL_KNOWLEDGE'));
const silenceReady = all(silenceVisible, flag('OWNERLESS_FORCE_CONTROL'), flag('OWNERLESS_TRUTH_CONFIRMED'));

const rootNodes: Record<string, Node> = {
  'act1.body': node('act1.body', 'cinematic', [transition('act1.checkpoint')], {
    presentation: 'Aubin Ferrand, comptable de la ville, est retrouvé mort dans une ruelle. Une lame porte encore le poinçon de la Forgeronne. Gil, débardeur ivre, dormait à proximité.',
  }),
  'act1.checkpoint': node('act1.checkpoint', 'checkpoint', [transition('act1.kaede')]),
  'act1.kaede': node('act1.kaede', 'dialogue', [transition('act1.coordination')], {
    presentation: 'Kaede veut clore l’affaire rapidement. « Tout désigne Gil. Dites-moi comment vous comptez procéder, et je vous donnerai le temps nécessaire. »',
    config: { speaker: 'npc-kaede', portrait: '/images/classes/knight/0/calm/0_00001_.webp' },
  }),
  'act1.coordination': node('act1.coordination', 'choice', [], {
    presentation: 'L’enquête peut sembler résolue trop vite. Chaque piste laisse une trace, mais aucune ne doit être confondue avec une certitude.',
    choices: [
      choice('inspect', 'Examiner la ruelle et la lame', 'call.inspect', { minutes: 30 }),
      choice('gil', 'Interroger Gil', 'call.gil', { minutes: 30 }),
      choice('witnesses', 'Chercher des témoins dans les rues', 'call.witnesses', { minutes: 30 }),
      choice('accuse', 'Accuser Gil immédiatement', 'act1.accusation', {
        effects: [discover('OWNERLESS_GIL_ACCUSED', 'accusation', 'gil', { confirmed: false, type: 'témoignage' }), effect('ownerless-relation', 'ownerless:accuse-gil', { npc: 'npc-kaede', delta: -10 })],
      }),
      choice('defend', 'Défendre Gil', 'act1.defend', {
        effects: [discover('OWNERLESS_GIL_DEFENDED', 'défense', 'gil', { confirmed: false, type: 'témoignage' }), effect('ownerless-relation', 'ownerless:defend-gil', { npc: 'npc-kaede', delta: 10 })],
      }),
      choice('refuse', 'Refuser de conclure trop vite', 'act1.refuse'),
      choice('confront', 'Confronter les premières contradictions', 'act1.confront', { enabledWhen: flag('OWNERLESS_BLADE_EXAMINED') }),
    ],
  }),
  'call.inspect': subgraph('call.inspect', 'inspect_scene', 'act1.coordination'),
  'call.gil': subgraph('call.gil', 'interrogate_gil', 'act1.coordination'),
  'call.witnesses': subgraph('call.witnesses', 'search_witnesses', 'act1.coordination'),
  'act1.accusation': node('act1.accusation', 'dialogue', [transition('act1.coordination')], {
    presentation: 'Vous désignez Gil. Kaede note votre accusation sans la transformer en vérité. Le témoin pourrait se dérober, et la version officielle se durcit.',
  }),
  'act1.defend': node('act1.defend', 'dialogue', [transition('act1.coordination')], {
    presentation: 'Vous rappelez que l’ivresse n’est pas une preuve. Kaede accepte de vous laisser conserver une partie de l’enquête.',
  }),
  'act1.refuse': node('act1.refuse', 'narration', [transition('act1.coordination')], {
    presentation: 'Vous refusez de transformer une coïncidence en culpabilité. L’affaire reste ouverte, mais les autorités pourraient préférer une conclusion rapide.',
  }),
  'act1.confront': node('act1.confront', 'condition', [
    transition('act2.reveal', flag('OWNERLESS_BLADE_EXAMINED')),
    transition('act1.incomplete'),
  ]),
  'act1.incomplete': node('act1.incomplete', 'narration', [transition('act1.coordination')], {
    presentation: 'Les contradictions sont encore trop fragiles. Examinez la lame et faites préciser son poinçon avant d’affronter la version officielle.',
  }),
  'act2.reveal': node('act2.reveal', 'cinematic', [transition('act2.checkpoint', undefined, [discover('OWNERLESS_OATH_REVEALED', 'lames', 'trois-lames-de-serment', { confirmed: true, importance: 3, type: 'révélation', subject: 'lames-de-serment' })])], {
    presentation: 'La lame n’appartient pas à un criminel ordinaire : elle fait partie des trois lames de serment qui scellent une trêve. Verser son sang pourrait être lu comme une rupture du pacte.',
  },),
  'act2.checkpoint': node('act2.checkpoint', 'checkpoint', [transition('act2.coordination')]),
  'act2.coordination': node('act2.coordination', 'choice', [], {
    presentation: 'La ville des masques apparaît : les Familles pèsent par les contrats, les Clans par les serments et les forces, les Ordres par leurs propres intérêts.',
    choices: [
      choice('families', 'Enquêter auprès des Familles', 'call.families', { minutes: 45 }),
      choice('clans', 'Enquêter auprès des Clans', 'call.clans', { minutes: 45 }),
      choice('orders', 'Enquêter auprès des Ordres', 'call.orders', { minutes: 45 }),
      choice('underworld', 'Descendre dans les bas-fonds', 'travel.underworld_outbound', { minutes: 45 }),
      choice('forge', 'Retourner voir la Forgeronne', 'call.forge', { minutes: 45 }),
      choice('kaede', 'Comparer votre version avec Kaede', 'call.kaede', { minutes: 45 }),
      choice('council', 'Demander une place au Conseil nocturne', 'act2.confront', { enabledWhen: councilReady }),
    ],
  }),
  'call.families': subgraph('call.families', 'families_investigation', 'act2.coordination'),
  'call.clans': subgraph('call.clans', 'clans_investigation', 'act2.coordination'),
  'call.orders': subgraph('call.orders', 'orders_investigation', 'act2.coordination'),
  'travel.underworld_outbound': node('travel.underworld_outbound', 'travel', [transition('call.underworld')], {
    config: { quest: OWNERLESS_BLADE_SCENARIO_ID, to: 'hameau-des-passeurs', correlationId: 'ownerless:travel:underworld-outbound' },
  }),
  'call.underworld': subgraph('call.underworld', 'underworld_investigation', 'travel.underworld_return'),
  'travel.underworld_return': node('travel.underworld_return', 'travel', [transition('act2.coordination')], {
    config: { quest: OWNERLESS_BLADE_SCENARIO_ID, to: 'city', correlationId: 'ownerless:travel:underworld-return' },
  }),
  'call.forge': subgraph('call.forge', 'forge_analysis', 'act2.coordination'),
  'call.kaede': subgraph('call.kaede', 'kaede_meeting', 'act2.coordination'),
  'act2.confront': node('act2.confront', 'condition', [
    transition('act3.invitation', councilReady),
    transition('act2.incomplete'),
  ]),
  'act2.incomplete': node('act2.incomplete', 'narration', [transition('act2.coordination')], {
    presentation: 'Kaede ne peut pas vous faire entrer sans un dossier cohérent. Il manque encore des appuis ou une découverte sur les lames de serment.',
  }),
  'act3.invitation': node('act3.invitation', 'cinematic', [transition('act3.checkpoint', undefined, [discover('OWNERLESS_COUNCIL_SUMMONS', 'invitation', 'conseil-nocturne', { confirmed: true, type: 'accord', subject: 'conseil' })])], {
    presentation: 'Une convocation anonyme annonce le Conseil nocturne. Les puissances de la ville y laisseront leurs masques ; la puissance obscure y révèle une partie de son jeu.',
  }),
  'act3.checkpoint': node('act3.checkpoint', 'checkpoint', [transition('act3.rendezvous')]),
  'act3.rendezvous': node('act3.rendezvous', 'choice', [], {
    presentation: 'Le rendez-vous a une heure dans le monde. Vous pouvez y aller maintenant ou attendre le message de convocation.',
    choices: [
      choice('now', 'Se rendre immédiatement au Conseil', 'act3.council'),
      choice('wait', 'Attendre la convocation', 'act3.wait_message'),
    ],
  }),
  'act3.wait_message': node('act3.wait_message', 'wait', [transition('act3.council')], {
    config: { eventType: 'NARRATIVE_APPOINTMENT', correlationId: 'ownerless:council', offset: 30, priority: 4, onDeadline: 'continue' },
  }),
  'act3.council': node('act3.council', 'choice', [], {
    presentation: 'Le Conseil nocturne réunit les puissances. Vous pouvez participer ouvertement, observer discrètement ou tenter une infiltration.',
    choices: [
      choice('attend', 'Participer ouvertement', 'call.council_attend', { minutes: 60 }),
      choice('observe', 'Observer discrètement', 'call.council_observe', { minutes: 45 }),
      choice('infiltrate', 'S’infiltrer parmi les agents', 'call.council_infiltrate', { enabledWhen: any(flag('OWNERLESS_COVER'), flag('OWNERLESS_BLACK_CONTACT')), minutes: 60 }),
      choice('absent', 'Ne pas y aller', 'act3.absent'),
    ],
  }),
  'call.council_attend': subgraph('call.council_attend', 'council_attendance', 'act3.aftermath'),
  'call.council_observe': subgraph('call.council_observe', 'council_observation', 'act3.aftermath'),
  'call.council_infiltrate': subgraph('call.council_infiltrate', 'council_infiltration', 'act3.aftermath'),
  'act3.absent': node('act3.absent', 'narration', [transition('act3.aftermath', undefined, [discover('OWNERLESS_INDIRECT_INTEL', 'information', 'indirecte', { confirmed: false, visibility: 'private', type: 'information clandestine' })])], {
    presentation: 'Vous restez absent. Le Conseil avance sans vous ; certaines informations vous parviendront indirectement, d’autres seront perdues.',
  },),
  'act3.aftermath': node('act3.aftermath', 'condition', [transition('act4.open')]),
  'act4.open': node('act4.open', 'choice', [], {
    presentation: 'Les pistes concurrentes ne sont pas des boutons de fin. Seuls des actes, des appuis et des découvertes peuvent rendre une trajectoire accessible.',
    choices: [
      choice('peace', 'Protéger les témoins et démanteler les relais', 'call.peace_operation', { enabledWhen: peaceReady, minutes: 30 }),
      choice('black', 'Accepter une mission pour les ombres', 'call.black_operation', { enabledWhen: blackReady, minutes: 30 }),
      choice('war', 'Soutenir les rivalités de la ville', 'call.war_operation', { enabledWhen: warReady, minutes: 30 }),
      choice('silence', 'Prendre le contrôle des forces', 'call.silence_operation', {
        visibleWhen: silenceVisible,
        enabledWhen: silenceReady,
        visibility: 'hint',
        minutes: 30,
      }),
      choice('research', 'Poursuivre les recherches avant de s’engager', 'call.royal_research', { minutes: 45 }),
    ],
  }),
  'call.royal_research': subgraph('call.royal_research', 'royal_research', 'act4.open'),
  'call.peace_operation': subgraph('call.peace_operation', 'peace_operation', 'act4.peace'),
  'call.black_operation': subgraph('call.black_operation', 'black_operation', 'act4.black'),
  'call.war_operation': subgraph('call.war_operation', 'war_operation', 'act4.war'),
  'call.silence_operation': subgraph('call.silence_operation', 'silence_operation', 'act4.silence'),
  'act4.peace': node('act4.peace', 'cinematic', [transition('ending.peace', undefined, [effect('ownerless-resolve', 'unique:ownerless:resolve', { trajectory: 'peace' })])], {
    presentation: 'Vous engagez la protection des témoins et le démantèlement des relais. La trêve survit, mais la ville devra encore être pacifiée quête par quête.',
  },),
  'act4.black': node('act4.black', 'cinematic', [transition('ending.black', undefined, [effect('ownerless-resolve', 'unique:ownerless:resolve', { trajectory: 'black' })])], {
    presentation: 'Votre discrétion et votre épreuve vous valent une place clandestine. You devient la Quatrième Lame et accède à l’Ordre de la Main Noire.',
  },),
  'act4.war': node('act4.war', 'cinematic', [transition('ending.war', undefined, [effect('ownerless-resolve', 'unique:ownerless:resolve', { trajectory: 'war' })])], {
    presentation: 'Vous exploitez les divisions et brisez les accords. La trêve s’effondre ; You devient un acteur de la Guerre des clans.',
  },),
  'act4.silence': node('act4.silence', 'cinematic', [transition('ending.silence', undefined, [effect('ownerless-resolve', 'unique:ownerless:resolve', { trajectory: 'silence' })])], {
    presentation: 'Vous avez pris le contrôle des forces nécessaires et confirmé la Vérité : une Bête royale gouverne le royaume, actuellement endormie. Le silence ouvre la voie secrète.',
  },),
  'ending.peace': ending('ending.peace'),
  'ending.black': ending('ending.black'),
  'ending.war': ending('ending.war'),
  'ending.silence': ending('ending.silence'),
};

const inspectScene: SubgraphDefinition = {
  entry: 'scene.observe',
  nodes: {
    'scene.observe': node('scene.observe', 'narration', [transition('scene.choice')], {
      presentation: 'La ruelle sent la pluie et le sang séché. Aubin tenait des registres ; la lame est plantée près du corps.',
    }),
    'scene.choice': node('scene.choice', 'choice', [], {
      choices: [
        choice('blade', 'Examiner la lame', 'scene.blade'),
        choice('body', 'Examiner le corps et les comptes', 'scene.body'),
        choice('leave', 'Laisser la scène aux autorités', 'scene.end'),
      ],
    }),
    'scene.blade': node('scene.blade', 'skill-check', [], {
      config: { quest: 'ownerless-blade', stat: 'espionage', difficulty: 8, successNode: 'scene.blade_success', failureNode: 'scene.blade_failure' },
    }),
    'scene.blade_success': node('scene.blade_success', 'narration', [transition('scene.end', undefined, [discover('OWNERLESS_BLADE_EXAMINED', 'lame', 'poinçon-forgeronne', { importance: 3 })])], {
      presentation: 'Vous reconnaissez le poinçon et l’usure cérémonielle de la lame.',
    },),
    'scene.blade_failure': node('scene.blade_failure', 'narration', [transition('scene.choice')], {
      presentation: 'La lumière est mauvaise : vous ne pouvez pas encore identifier le poinçon.',
    }),
    'scene.body': node('scene.body', 'dialogue', [transition('scene.body_clue')], {
      presentation: 'Les registres d’Aubin mentionnent des paiements récurrents liés à plusieurs puissances.',
    }),
    'scene.body_clue': node('scene.body_clue', 'objective', [transition('scene.choice', undefined, [discover('OWNERLESS_AUBIN_ACCOUNTS', 'comptable', 'registres', { type: 'indice matériel' })])], {
      presentation: 'Objectif : vérifier les activités du comptable.',
    }),
    'scene.end': ending('scene.end'),
  },
};

const interrogateGil: SubgraphDefinition = {
  entry: 'gil.intro',
  nodes: {
    'gil.intro': node('gil.intro', 'dialogue', [transition('gil.choice')], {
      presentation: 'Gil bafouille qu’il dormait. Son ivresse rend son témoignage fragile, mais sa peur semble réelle.',
      config: { speaker: 'gil' },
    }),
    'gil.choice': node('gil.choice', 'choice', [], {
      choices: [
        choice('press', 'Presser Gil sur ce qu’il a vu', 'gil.skill'),
        choice('defend', 'Le dissuader de fuir', 'gil.defended'),
        choice('accuse', 'L’accuser devant les témoins', 'gil.accused'),
      ],
    }),
    'gil.skill': node('gil.skill', 'skill-check', [], {
      config: { quest: 'ownerless-blade', stat: 'diplomacy', difficulty: 9, successNode: 'gil.success', failureNode: 'gil.failure' },
    }),
    'gil.success': node('gil.success', 'dialogue', [transition('gil.wait', undefined, [discover('OWNERLESS_GIL_TESTIMONY', 'témoignage', 'lame-cérémonielle', { confirmed: false, type: 'témoignage', subject: 'gil' })])], {
      presentation: 'Gil décrit une lame cérémonielle et un homme qui évitait les regards.',
    },),
    'gil.failure': node('gil.failure', 'dialogue', [transition('gil.wait', undefined, [discover('OWNERLESS_GIL_HOSTILE', 'témoignage', 'refus', { confirmed: true, type: 'témoignage', subject: 'gil' })])], {
      presentation: 'Gil se replie sur son ivresse et refuse de continuer.',
    }),
    'gil.defended': node('gil.defended', 'dialogue', [transition('gil.wait', undefined, [discover('OWNERLESS_GIL_TRUST', 'témoignage', 'protection', { confirmed: false, type: 'témoignage', subject: 'gil' })])], {
      presentation: 'Vous lui promettez protection ; il accepte de parler plus tard.',
    }),
    'gil.accused': node('gil.accused', 'dialogue', [transition('gil.end', undefined, [discover('OWNERLESS_GIL_ACCUSED', 'accusation', 'gil', { confirmed: false, type: 'témoignage', subject: 'gil' }), discover('OWNERLESS_WITNESS_LOST', 'témoin', 'gil-parti', { confirmed: true, type: 'témoignage', subject: 'gil' })])], {
      presentation: 'Gil fuit avant d’avoir livré son témoignage.',
    }),
    'gil.wait': node('gil.wait', 'wait', [transition('gil.after_wait')], {
      config: { eventType: 'PERSON_STATUS_CHANGED', correlationId: 'ownerless:gil:departure', offset: 60, priority: 2, onDeadline: 'continue' },
    }),
    'gil.after_wait': node('gil.after_wait', 'condition', [transition('gil.end')]),
    'gil.end': ending('gil.end'),
  },
};

const searchWitnesses: SubgraphDefinition = {
  entry: 'witnesses.streets',
  nodes: {
    'witnesses.streets': node('witnesses.streets', 'narration', [transition('witnesses.choice')], {
      presentation: 'Les rues parlent peu, mais Ino et les bas-fonds conservent des rumeurs.',
    }),
    'witnesses.choice': node('witnesses.choice', 'choice', [], {
      choices: [
        choice('ino', 'Consulter Ino', 'witnesses.ino'),
        choice('observe', 'Observer discrètement les bas-fonds', 'witnesses.skill'),
      ],
    }),
    'witnesses.ino': node('witnesses.ino', 'dialogue', [transition('witnesses.end', undefined, [discover('OWNERLESS_INO_TESTIMONY', 'témoignage', 'familles', { confirmed: false, type: 'témoignage', subject: 'ino' })])], {
      presentation: 'Ino raconte que les Familles ont financé des silences, sans donner de nom définitif.',
      config: { speaker: 'npc-ino' },
    }),
    'witnesses.skill': node('witnesses.skill', 'skill-check', [], {
      config: { quest: 'ownerless-blade', stat: 'espionage', difficulty: 10, successNode: 'witnesses.success', failureNode: 'witnesses.failure' },
    }),
    'witnesses.success': node('witnesses.success', 'narration', [transition('witnesses.end', undefined, [discover('OWNERLESS_UNDERWORLD_CLUE', 'réseau', 'messagers', { type: 'indice matériel' })])], {
      presentation: 'Vous repérez un réseau de messagers reliant les bas-fonds à une réunion privée.',
    }),
    'witnesses.failure': node('witnesses.failure', 'narration', [transition('witnesses.end', undefined, [discover('OWNERLESS_WITNESS_LOST', 'témoin', 'bas-fonds', { confirmed: true, type: 'témoignage' })])], {
      presentation: 'Un témoin a disparu avant votre observation.',
    }),
    'witnesses.end': ending('witnesses.end'),
  },
};

const forgeAnalysis: SubgraphDefinition = {
  entry: 'forge.intro',
  nodes: {
    'forge.intro': node('forge.intro', 'dialogue', [transition('forge.choice')], {
      presentation: 'La Forgeronne reconnaît son poinçon, mais refuse de parler avant d’avoir examiné la lame.',
      config: { speaker: 'npc-forgeronne' },
    }),
    'forge.choice': node('forge.choice', 'choice', [], {
      choices: [
        choice('poincon', 'Faire expertiser le poinçon', 'forge.skill'),
        choice('serment', 'Demander le récit des lames de serment', 'forge.lore'),
      ],
    }),
    'forge.skill': node('forge.skill', 'skill-check', [], {
      config: { quest: 'ownerless-blade', stat: 'command', difficulty: 11, successNode: 'forge.success', failureNode: 'forge.failure' },
    }),
    'forge.success': node('forge.success', 'dialogue', [transition('forge.end', undefined, [discover('OWNERLESS_OATH_FORGE', 'serment', 'trois-lames', { importance: 3, type: 'serment' }), discover('OWNERLESS_BLADE_EXAMINED', 'lame', 'poinçon-forgeronne', { importance: 3 })])], {
      presentation: 'Le poinçon appartient aux trois lames de serment.',
    }),
    'forge.failure': node('forge.failure', 'dialogue', [transition('forge.choice')], {
      presentation: 'La Forgeronne demande une lumière meilleure ; vous pouvez réessayer.',
    }),
    'forge.lore': node('forge.lore', 'dialogue', [transition('forge.end', undefined, [discover('OWNERLESS_OATH_FORGE', 'serment', 'trois-lames', { importance: 3, type: 'serment' })])], {
      presentation: 'Trois lames scellent la trêve entre les Familles, les Clans et les Ordres.',
    }),
    'forge.end': ending('forge.end'),
  },
};

const kaedeMeeting: SubgraphDefinition = {
  entry: 'kaede.talk',
  nodes: {
    'kaede.talk': node('kaede.talk', 'dialogue', [transition('kaede.choice')], {
      presentation: 'Kaede attend votre version des faits.',
      config: { speaker: 'npc-kaede', portrait: '/images/classes/knight/0/calm/0_00001_.webp' },
    }),
    'kaede.choice': node('kaede.choice', 'choice', [], {
      choices: [
        choice('trust', 'Lui montrer les contradictions', 'kaede.trust'),
        choice('authority', 'Lui demander de classer l’affaire', 'kaede.authority'),
        choice('confront', 'Lui opposer la version des bas-fonds', 'kaede.confront', { enabledWhen: flag('OWNERLESS_UNDERWORLD_CLUE') }),
      ],
    }),
    'kaede.trust': node('kaede.trust', 'dialogue', [transition('kaede.end', undefined, [discover('OWNERLESS_OATH_KAEDE', 'accord', 'kaede-soutien', { type: 'accord', subject: 'kaede' }), discover('OWNERLESS_KAEDE_ALLIANCE', 'alliance', 'kaede', { type: 'engagement', subject: 'kaede' })])], {
      presentation: 'Kaede accepte de vous soutenir auprès du Conseil.',
    }),
    'kaede.authority': node('kaede.authority', 'dialogue', [transition('kaede.end', undefined, [discover('OWNERLESS_AUTHORITIES_TRUST', 'autorité', 'classement', { confirmed: false, type: 'accord' })])], {
      presentation: 'Kaede préfère confier l’affaire aux autorités.',
    }),
    'kaede.confront': node('kaede.confront', 'dialogue', [transition('kaede.end', undefined, [discover('OWNERLESS_OATH_KAEDE', 'accord', 'kaede-doute', { type: 'accord', subject: 'kaede' }), discover('OWNERLESS_KAEDE_DOUBT', 'doute', 'version-officielle', { confirmed: true, type: 'contradiction', subject: 'kaede' })])], {
      presentation: 'Kaede reconnaît que la version officielle ne résiste pas aux bas-fonds.',
    }),
    'kaede.end': ending('kaede.end'),
  },
};

const familiesInvestigation: SubgraphDefinition = {
  entry: 'families.intro',
  nodes: {
    'families.intro': node('families.intro', 'narration', [transition('families.choice')], {
      presentation: 'Les Familles disposent d’une puissance économique et contractuelle.',
    }),
    'families.choice': node('families.choice', 'choice', [], {
      choices: [
        choice('contracts', 'Examiner les contrats', 'families.skill'),
        choice('encounter', 'Rencontrer un représentant', 'families.encounter'),
      ],
    }),
    'families.skill': node('families.skill', 'skill-check', [], {
      config: { quest: 'ownerless-blade', stat: 'command', difficulty: 12, successNode: 'families.success', failureNode: 'families.failure' },
    }),
    'families.success': node('families.success', 'narration', [transition('families.end', undefined, [discover('OWNERLESS_FAMILIES_POWER', 'puissance', 'contrats', { type: 'indice matériel' }), discover('OWNERLESS_FAMILIES_ALLIANCE', 'alliance', 'familles', { confirmed: false, type: 'accord' })])], {
      presentation: 'Vous comprenez comment les contrats peuvent être utilisés comme des serments.',
    }),
    'families.failure': node('families.failure', 'narration', [transition('families.choice')], {
      presentation: 'Les archives sont gardées ; vous pouvez chercher une autre approche.',
    }),
    'families.encounter': node('families.encounter', 'dialogue', [transition('families.end', undefined, [discover('OWNERLESS_FAMILIES_POWER', 'puissance', 'contrats', { type: 'indice matériel' })])], {
      presentation: 'Le représentant parle de stabilité contractuelle, pas de bonté.',
    }),
    'families.end': ending('families.end'),
  },
};

const clansInvestigation: SubgraphDefinition = {
  entry: 'clans.intro',
  nodes: {
    'clans.intro': node('clans.intro', 'dialogue', [transition('clans.choice')], {
      presentation: 'Les Clans fondent leur puissance sur les alliances, les serments et leurs forces.',
    }),
    'clans.choice': node('clans.choice', 'choice', [], {
      choices: [
        choice('oaths', 'Écouter les serments', 'clans.oaths'),
        choice('forces', 'Évaluer les forces', 'clans.skill'),
      ],
    }),
    'clans.oaths': node('clans.oaths', 'dialogue', [transition('clans.end', undefined, [discover('OWNERLESS_CLANS_POWER', 'puissance', 'serments', { type: 'serment' }), discover('OWNERLESS_CLANS_OATH', 'serment', 'alliances', { type: 'serment' })])], {
      presentation: 'Un serment peut lier deux puissances sans les rendre alignées.',
    }),
    'clans.skill': node('clans.skill', 'skill-check', [], {
      config: { quest: 'ownerless-blade', stat: 'strength', difficulty: 12, successNode: 'clans.success', failureNode: 'clans.failure' },
    }),
    'clans.success': node('clans.success', 'narration', [transition('clans.end', undefined, [discover('OWNERLESS_CLANS_POWER', 'puissance', 'forces', { type: 'indice matériel' }), discover('OWNERLESS_FORCE_ASSESSMENT', 'forces', 'évaluées', { type: 'indice matériel' }), discover('OWNERLESS_RIVALRY_EXPLOITED', 'rivalités', 'identifiées', { type: 'information clandestine' })])], {
      presentation: 'Vous évaluez les forces disponibles et les rivalités internes.',
    }),
    'clans.failure': node('clans.failure', 'narration', [transition('clans.choice')], {
      presentation: 'Les gardes vous obligent à revenir avec une meilleure couverture.',
    }),
    'clans.end': ending('clans.end'),
  },
};

const ordersInvestigation: SubgraphDefinition = {
  entry: 'orders.intro',
  nodes: {
    'orders.intro': node('orders.intro', 'narration', [transition('orders.choice')], {
      presentation: 'Les Ordres poursuivent leurs propres intérêts. La Main Noire agit dans l’ombre.',
    }),
    'orders.choice': node('orders.choice', 'choice', [], {
      choices: [
        choice('black', 'Chercher la Main Noire', 'orders.black'),
        choice('other', 'Interroger les autres Ordres', 'orders.other'),
      ],
    }),
    'orders.black': node('orders.black', 'dialogue', [transition('orders.trial', undefined, [discover('OWNERLESS_BLACK_CONTACT', 'contact', 'main-noire', { confirmed: false, visibility: 'private', type: 'information clandestine', subject: 'main-noire' }), discover('OWNERLESS_ORDERS_POWER', 'puissance', 'ordres', { type: 'indice matériel' })])], {
      presentation: 'Un agent clandestin accepte de vous parler si vous démontrez votre discrétion.',
    }),
    'orders.other': node('orders.other', 'dialogue', [transition('orders.end', undefined, [discover('OWNERLESS_ORDERS_POWER', 'puissance', 'ordres', { type: 'indice matériel' }), discover('OWNERLESS_ORDERS_DIVERSITY', 'ordres', 'intérêts-divergents', { type: 'témoignage' })])], {
      presentation: 'Les autres Ordres défendent des intérêts divergents.',
    }),
    'orders.trial': node('orders.trial', 'choice', [], {
      choices: [
        choice('accept', 'Accepter une petite épreuve', 'orders.trial_skill'),
        choice('decline', 'Refuser pour le moment', 'orders.end'),
      ],
    }),
    'orders.trial_skill': node('orders.trial_skill', 'skill-check', [], {
      config: { quest: 'ownerless-blade', stat: 'espionage', difficulty: 13, successNode: 'orders.trial_success', failureNode: 'orders.trial_failure' },
    }),
    'orders.trial_success': node('orders.trial_success', 'narration', [transition('orders.end', undefined, [discover('OWNERLESS_BLACK_TRIAL', 'épreuve', 'réussie', { visibility: 'private', type: 'engagement', subject: 'main-noire' }), discover('OWNERLESS_COVER', 'couverture', 'clandestine', { visibility: 'private', type: 'information clandestine' })])], {
      presentation: 'Vous passez l’épreuve et obtenez une couverture clandestine.',
    }),
    'orders.trial_failure': node('orders.trial_failure', 'narration', [transition('orders.end')], {
      presentation: 'L’épreuve échoue, mais le contact clandestin reste possible une autre fois.',
    }),
    'orders.end': ending('orders.end'),
  },
};

const underworldInvestigation: SubgraphDefinition = {
  entry: 'underworld.intro',
  nodes: {
    'underworld.intro': node('underworld.intro', 'narration', [transition('underworld.choice')], {
      presentation: 'Les bas-fonds connaissent les rumeurs avant les autorités.',
    }),
    'underworld.choice': node('underworld.choice', 'choice', [], {
      choices: [
        choice('rumor', 'Suivre une rumeur', 'underworld.rumor'),
        choice('infiltrate', 'S’infiltrer discrètement', 'underworld.skill'),
      ],
    }),
    'underworld.rumor': node('underworld.rumor', 'dialogue', [transition('underworld.wait', undefined, [discover('OWNERLESS_RUMOR', 'rumeur', 'témoin-qui-part', { confirmed: false, type: 'rumeur', subject: 'ownerless' })])], {
      presentation: 'Une rumeur affirme qu’un témoin va quitter la ville. Elle n’est pas confirmée.',
    }),
    'underworld.skill': node('underworld.skill', 'skill-check', [], {
      config: { quest: 'ownerless-blade', stat: 'espionage', difficulty: 14, successNode: 'underworld.success', failureNode: 'underworld.failure' },
    }),
    'underworld.success': node('underworld.success', 'narration', [transition('underworld.end', undefined, [discover('OWNERLESS_UNDERWORLD_CLUE', 'réseau', 'messagers', { type: 'indice matériel' }), discover('OWNERLESS_NETWORK_CONFIRMED', 'réseau', 'clandestin-confirmé', { importance: 3, visibility: 'private', type: 'information clandestine', subject: 'ownerless' })])], {
      presentation: 'Vous confirmez l’existence d’un réseau clandestin.',
    }),
    'underworld.failure': node('underworld.failure', 'narration', [transition('underworld.wait', undefined, [discover('OWNERLESS_DISCOVERED', 'couverture', 'compromise', { confirmed: true, visibility: 'private', type: 'information clandestine' })])], {
      presentation: 'Vous êtes repéré. La rumeur circulera, mais vous pouvez encore récupérer une information indirectement.',
    }),
    'underworld.wait': node('underworld.wait', 'wait', [transition('underworld.after')], {
      config: { eventType: 'NARRATIVE_RUMOR_SPREAD', correlationId: 'ownerless:rumor', offset: 120, priority: 3, onDeadline: 'continue' },
    }),
    'underworld.after': node('underworld.after', 'condition', [transition('underworld.end')]),
    'underworld.end': ending('underworld.end'),
  },
};

const councilAttendance: SubgraphDefinition = {
  entry: 'council.arrival',
  nodes: {
    'council.arrival': node('council.arrival', 'cinematic', [transition('council.choice')], {
      presentation: 'Les puissances se présentent derrière leurs masques. Le Conseil nocturne commence.',
    }),
    'council.choice': node('council.choice', 'choice', [], {
      choices: [
        choice('peace', 'Soutenir Kaede et protéger la trêve', 'council.peace'),
        choice('black', 'Observer les agents clandestins', 'council.black'),
        choice('forces', 'Prendre le pouls des forces', 'council.forces'),
        choice('truth', 'Demander des comptes sur le pouvoir royal', 'council.royal', { visibleWhen: flag('OWNERLESS_NETWORK_CONFIRMED') }),
      ],
    }),
    'council.peace': node('council.peace', 'dialogue', [transition('council.end', undefined, [discover('OWNERLESS_PEACE_PREPARE', 'engagement', 'protéger-la-trêve', { type: 'engagement' }), discover('OWNERLESS_KAEDE_ALLIANCE', 'alliance', 'kaede', { type: 'engagement', subject: 'kaede' })])], {
      presentation: 'Vous vous engagez à protéger les témoins et la trêve.',
    }),
    'council.black': node('council.black', 'dialogue', [transition('council.end', undefined, [discover('OWNERLESS_BLACK_CONTACT', 'contact', 'main-noire', { confirmed: false, visibility: 'private', type: 'information clandestine', subject: 'main-noire' }), discover('OWNERLESS_NETWORK_CONFIRMED', 'réseau', 'clandestin-confirmé', { importance: 3, visibility: 'private', type: 'information clandestine', subject: 'ownerless' })])], {
      presentation: 'Vous repérez les agents clandestins et confirmez l’existence du réseau.',
    }),
    'council.forces': node('council.forces', 'narration', [transition('council.end', undefined, [discover('OWNERLESS_FORCE_CONTROL', 'forces', 'contrôlables', { visibility: 'private', type: 'information clandestine' }), discover('OWNERLESS_FORCE_ASSESSMENT', 'forces', 'évaluées', { type: 'indice matériel' })])], {
      presentation: 'Vous évaluez les forces qui pourraient être contrôlées.',
    }),
    'council.royal': node('council.royal', 'dialogue', [transition('council.end', undefined, [discover('OWNERLESS_ROYAL_KNOWLEDGE', 'pouvoir royal', 'pouvoir-caché', { confirmed: false, visibility: 'private', type: 'information royale', subject: 'bête-royale' })])], {
      presentation: 'Un interlocuteur refuse de nommer la Bête, mais reconnaît l’existence d’un pouvoir royal caché.',
    }),
    'council.end': ending('council.end'),
  },
};

const councilObservation: SubgraphDefinition = {
  entry: 'observe.intro',
  nodes: {
    'observe.intro': node('observe.intro', 'narration', [transition('observe.skill')], {
      presentation: 'Vous observez la réunion sans être vu.',
    }),
    'observe.skill': node('observe.skill', 'skill-check', [], {
      config: { quest: 'ownerless-blade', stat: 'espionage', difficulty: 14, successNode: 'observe.success', failureNode: 'observe.failure' },
    }),
    'observe.success': node('observe.success', 'narration', [transition('observe.end', undefined, [discover('OWNERLESS_NETWORK_CONFIRMED', 'réseau', 'clandestin-confirmé', { importance: 3, visibility: 'private', type: 'information clandestine', subject: 'ownerless' }), discover('OWNERLESS_INDIRECT_INTEL', 'information', 'indirecte', { confirmed: false, visibility: 'private', type: 'information clandestine' })])], {
      presentation: 'Vous identifiez un réseau clandestin et ses relations avec plusieurs puissances.',
    }),
    'observe.failure': node('observe.failure', 'narration', [transition('observe.end', undefined, [discover('OWNERLESS_ABSENT_COUNCIL', 'conseil', 'absent-ou-découvert', { confirmed: true, visibility: 'private', type: 'contradiction' }), discover('OWNERLESS_INDIRECT_INTEL', 'information', 'indirecte', { confirmed: false, visibility: 'private', type: 'information clandestine' })])], {
      presentation: 'Vous êtes découvert et devez vous retirer ; vous obtiendrez seulement des informations indirectes.',
    }),
    'observe.end': ending('observe.end'),
  },
};

const councilInfiltration: SubgraphDefinition = {
  entry: 'infiltrate.intro',
  nodes: {
    'infiltrate.intro': node('infiltrate.intro', 'narration', [transition('infiltrate.skill')], {
      presentation: 'Votre couverture vous permet de vous approcher des agents.',
    }),
    'infiltrate.skill': node('infiltrate.skill', 'skill-check', [], {
      config: { quest: 'ownerless-blade', stat: 'espionage', difficulty: 15, successNode: 'infiltrate.success', failureNode: 'infiltrate.failure' },
    }),
    'infiltrate.success': node('infiltrate.success', 'narration', [transition('infiltrate.end', undefined, [discover('OWNERLESS_COVER', 'couverture', 'clandestine', { visibility: 'private', type: 'information clandestine' }), discover('OWNERLESS_BLACK_CONTACT', 'contact', 'main-noire', { confirmed: false, visibility: 'private', type: 'information clandestine', subject: 'main-noire' }), discover('OWNERLESS_NETWORK_CONFIRMED', 'réseau', 'clandestin-confirmé', { importance: 3, visibility: 'private', type: 'information clandestine', subject: 'ownerless' })])], {
      presentation: 'Vous écoutez les agents sans être découvert.',
    }),
    'infiltrate.failure': node('infiltrate.failure', 'dialogue', [transition('infiltrate.end', undefined, [discover('OWNERLESS_DISCOVERED', 'couverture', 'compromise', { confirmed: true, visibility: 'private', type: 'information clandestine' }), discover('OWNERLESS_INDIRECT_INTEL', 'information', 'indirecte', { confirmed: false, visibility: 'private', type: 'information clandestine' })])], {
      presentation: 'Vous êtes découvert, mais parvenez à vous retirer avec une information indirecte.',
    }),
    'infiltrate.end': ending('infiltrate.end'),
  },
};

const peaceOperation: SubgraphDefinition = {
  entry: 'peace.prepare',
  nodes: {
    'peace.prepare': node('peace.prepare', 'narration', [transition('peace.choice')], {
      presentation: 'Les relais clandestins utilisent les tensions pour isoler les témoins. Vous pouvez protéger les personnes ou couper les communications.',
    }),
    'peace.choice': node('peace.choice', 'choice', [], {
      choices: [
        choice('protect', 'Protéger les témoins', 'peace.protect'),
        choice('communicate', 'Couper les communications des relais', 'peace.communicate'),
      ],
    }),
    'peace.protect': node('peace.protect', 'dialogue', [transition('peace.end', undefined, [discover('OWNERLESS_PEACE_PROTECTED', 'témoins', 'protégés', { type: 'engagement' })])], {
      presentation: 'Vous placez les témoins sous protection et leur faites confiance pour raconter les provocations.',
    }),
    'peace.communicate': node('peace.communicate', 'dialogue', [transition('peace.end', undefined, [discover('OWNERLESS_PEACE_COMMUNICATION_CUT', 'réseau', 'communications-coupées', { type: 'information clandestine' })])], {
      presentation: 'Vous interceptez les messages et isolez les relais sans transformer la trêve en guerre ouverte.',
    }),
    'peace.end': ending('peace.end'),
  },
};

const blackOperation: SubgraphDefinition = {
  entry: 'black.prepare',
  nodes: {
    'black.prepare': node('black.prepare', 'narration', [transition('black.choice')], {
      presentation: 'La Main Noire propose une mission dont la couverture doit survivre à l’échec comme à la réussite.',
    }),
    'black.choice': node('black.choice', 'choice', [], {
      choices: [
        choice('mission', 'Accomplir la mission clandestine', 'black.mission'),
        choice('cover', 'Protéger votre couverture avant d’agir', 'black.cover'),
      ],
    }),
    'black.mission': node('black.mission', 'dialogue', [transition('black.end', undefined, [discover('OWNERLESS_BLACK_MISSION', 'mission', 'accomplie', { visibility: 'private', type: 'engagement', subject: 'main-noire' })])], {
      presentation: 'Vous accomplissez l’opération sans laisser de trace publique.',
    }),
    'black.cover': node('black.cover', 'dialogue', [transition('black.end', undefined, [discover('OWNERLESS_COVER_PROTECTED', 'couverture', 'protégée', { visibility: 'private', type: 'information clandestine' })])], {
      presentation: 'Vous sacrificez une piste publique pour préserver votre identité clandestine.',
    }),
    'black.end': ending('black.end'),
  },
};

const warOperation: SubgraphDefinition = {
  entry: 'war.prepare',
  nodes: {
    'war.prepare': node('war.prepare', 'dialogue', [transition('war.choice')], {
      presentation: 'Les rivalités peuvent être soutenues ou exploitées. Chaque alliance laisse une force disponible pour la rupture.',
    }),
    'war.choice': node('war.choice', 'choice', [], {
      choices: [
        choice('ally', 'Sceller une alliance avec une puissance', 'war.ally'),
        choice('exploit', 'Exploiter une division existante', 'war.exploit'),
      ],
    }),
    'war.ally': node('war.ally', 'dialogue', [transition('war.end', undefined, [discover('OWNERLESS_WAR_ALLIANCE', 'alliance', 'guerre', { confirmed: false, type: 'accord' })])], {
      presentation: 'Vous donnez à une puissance une raison de rompre le pacte à vos côtés.',
    }),
    'war.exploit': node('war.exploit', 'narration', [transition('war.end', undefined, [discover('OWNERLESS_WAR_RIVALRY', 'rivalité', 'exploitée', { type: 'information clandestine' })])], {
      presentation: 'Vous laissez circuler une provocation entre deux rivaux et retirez vos forces.',
    }),
    'war.end': ending('war.end'),
  },
};

const silenceOperation: SubgraphDefinition = {
  entry: 'silence.prepare',
  nodes: {
    'silence.prepare': node('silence.prepare', 'narration', [transition('silence.choice')], {
      presentation: 'La Vérité est confirmée, mais le pouvoir royal ne tombera pas sans contrôle effectif des forces.',
    }),
    'silence.choice': node('silence.choice', 'choice', [], {
      choices: [
        choice('forces', 'Prendre le contrôle des forces', 'silence.forces'),
        choice('truth', 'Faire confirmer la Vérité aux détenteurs du pouvoir', 'silence.truth'),
      ],
    }),
    'silence.forces': node('silence.forces', 'narration', [transition('silence.end', undefined, [discover('OWNERLESS_SILENCE_FORCES', 'forces', 'contrôlées', { visibility: 'private', type: 'engagement' })])], {
      presentation: 'Vous placez les forces nécessaires sous votre autorité sans annoncer la Bête au public.',
    }),
    'silence.truth': node('silence.truth', 'cinematic', [transition('silence.end', undefined, [discover('OWNERLESS_SILENCE_TRUTH', 'vérité', 'partagée-clandestinement', { visibility: 'private', type: 'révélation', subject: 'bête-royale' })])], {
      presentation: 'Vous montrez la Vérité à ceux qui peuvent agir, dans un cercle fermé.',
    }),
    'silence.end': ending('silence.end'),
  },
};

const royalResearch: SubgraphDefinition = {
  entry: 'royal.intro',
  nodes: {
    'royal.intro': node('royal.intro', 'narration', [transition('royal.choice')], {
      presentation: 'Les archives royales et les témoignages clandestins peuvent croiser leurs contradictions.',
    }),
    'royal.choice': node('royal.choice', 'choice', [], {
      choices: [
        choice('archive', 'Comparer les archives royales', 'royal.skill', { enabledWhen: any(flag('OWNERLESS_NETWORK_CONFIRMED'), flag('OWNERLESS_INDIRECT_INTEL')) }),
        choice('witness', 'Croiser les témoignages clandestins', 'royal.witness', { enabledWhen: any(flag('OWNERLESS_BLACK_CONTACT'), flag('OWNERLESS_INDIRECT_INTEL')) }),
      ],
    }),
    'royal.skill': node('royal.skill', 'skill-check', [], {
      config: { quest: 'ownerless-blade', stat: 'command', difficulty: 16, successNode: 'royal.success', failureNode: 'royal.failure' },
    }),
    'royal.success': node('royal.success', 'narration', [transition('royal.truth_condition', undefined, [discover('OWNERLESS_ROYAL_KNOWLEDGE', 'pouvoir royal', 'archives', { confirmed: false, visibility: 'private', type: 'information royale', subject: 'bête-royale' }), discover('OWNERLESS_NETWORK_CONFIRMED', 'réseau', 'clandestin-confirmé', { importance: 3, visibility: 'private', type: 'information clandestine', subject: 'ownerless' })])], {
      presentation: 'Les archives mentionnent un pouvoir royal que le récit officiel passe sous silence.',
    }),
    'royal.failure': node('royal.failure', 'narration', [transition('royal.choice')], {
      presentation: 'Les archives sont incomplètes ; vous pouvez croiser une autre source.',
    }),
    'royal.witness': node('royal.witness', 'dialogue', [transition('royal.truth_condition', undefined, [discover('OWNERLESS_ROYAL_KNOWLEDGE', 'pouvoir royal', 'témoignages', { confirmed: false, visibility: 'private', type: 'information royale', subject: 'bête-royale' })])], {
      presentation: 'Les témoins clandestins décrivent un souverain qui ne semble pas être un homme.',
    }),
    'royal.truth_condition': node('royal.truth_condition', 'condition', [
      transition('royal.truth', all(flag('OWNERLESS_FORCE_CONTROL'), flag('OWNERLESS_ROYAL_KNOWLEDGE'), flag('OWNERLESS_NETWORK_CONFIRMED'))),
      transition('royal.incomplete'),
    ]),
    'royal.truth': node('royal.truth', 'cinematic', [transition('royal.end', undefined, [discover('OWNERLESS_TRUTH_CONFIRMED', 'vérité', 'bête-endormie', { confirmed: true, visibility: 'private', importance: 4, type: 'révélation', subject: 'bête-royale' })])], {
      presentation: 'La Vérité se confirme : une Bête royale gouverne le royaume et est actuellement endormie.',
    }),
    'royal.incomplete': node('royal.incomplete', 'narration', [transition('royal.choice')], {
      presentation: 'La Vérité n’est pas encore confirmée. Il manque des forces contrôlées ou une source fiable.',
    }),
    'royal.end': ending('royal.end'),
  },
};

export const ownerlessBladeScenario: ScenarioDefinition = {
  id: OWNERLESS_BLADE_SCENARIO_ID,
  version: 1,
  title: 'La lame sans propriétaire',
  entry: 'act1.body',
  nodes: rootNodes,
  graphs: {
    inspect_scene: inspectScene,
    interrogate_gil: interrogateGil,
    search_witnesses: searchWitnesses,
    forge_analysis: forgeAnalysis,
    kaede_meeting: kaedeMeeting,
    families_investigation: familiesInvestigation,
    clans_investigation: clansInvestigation,
    orders_investigation: ordersInvestigation,
    underworld_investigation: underworldInvestigation,
    council_attendance: councilAttendance,
    council_observation: councilObservation,
    council_infiltration: councilInfiltration,
    peace_operation: peaceOperation,
    black_operation: blackOperation,
    war_operation: warOperation,
    silence_operation: silenceOperation,
    royal_research: royalResearch,
  },
  repeat: 'once',
  variables: {
    act: 1,
    investigationComplete: false,
  },
  participants: {
    you: { kind: 'person', id: 'you' },
    kaede: { kind: 'person', id: 'npc-kaede' },
    forgeronne: { kind: 'person', id: 'npc-forgeronne' },
    ino: { kind: 'person', id: 'npc-ino' },
    gil: { kind: 'person', id: 'gil' },
    aubin: { kind: 'person', id: 'aubin-ferrand' },
  },
};

// Kept exported for structural tests and documentation generation.
export const ownerlessBladeGraphIds = Object.keys(ownerlessBladeScenario.graphs ?? {});
export const ownerlessBladeRootNodeCount = Object.keys(rootNodes).length;
export const ownerlessBladeSubgraphNodeCount = Object.values(ownerlessBladeScenario.graphs ?? {})
  .reduce((total, graph) => total + Object.keys(graph.nodes).length, 0);
export const ownerlessBladeChoiceCount = [
  ...Object.values(rootNodes),
  ...Object.values(ownerlessBladeScenario.graphs ?? {}).flatMap(graph => Object.values(graph.nodes)),
].reduce((total, current) => total + (current.choices?.length ?? 0), 0);
export const ownerlessBladeTransitionCount = [
  ...Object.values(rootNodes),
  ...Object.values(ownerlessBladeScenario.graphs ?? {}).flatMap(graph => Object.values(graph.nodes)),
].reduce((total, current) => total + current.transitions.length + (current.choices?.length ?? 0), 0);
