/**
 * Prologue narrative sequence (*Royaume Déchu*).
 *
 * Each step is a `NarrativeStep` rendered by the web `NarrativeOverlay`
 * (`apps/web/src/ui/narrative.js`). Steps with `next === null` simply close
 * the overlay when the player confirms; the game engine re-opens later steps
 * through story hooks (see `apps/api/src/gameState.ts`).
 *
 * Canon: Kael is the only narrator of the tutorial; Sœur Sylas takes over as
 * the player's permanent assistant after Kael is taken away (Plan 5.3).
 */

export interface NarrativeChoice {
  id: 'pragmatic' | 'investigate';
  label: string;
  flag: string;
}

export interface NarrativeStep {
  id: string;
  speaker: string;
  text: string;
  next: string | null;
  choices?: readonly NarrativeChoice[];
}

export const PROLOGUE_FIRST_STEP = 'prologue-awakening';

const STEPS: readonly NarrativeStep[] = [
  {
    id: 'prologue-awakening',
    speaker: 'Kael',
    text:
      'Respirez doucement, Seigneur. Le rituel vous a arraché aux cendres, mais votre corps est lié au Nexus. ' +
      'Quinze ans ont passé depuis la Purge des Marches… Malakor croit notre lignée éteinte. Il doit continuer de le croire.',
    next: 'prologue-bastion',
  },
  {
    id: 'prologue-bastion',
    speaker: 'Kael',
    text:
      'Voici l\u2019état d\u2019Helliyard, au cœur de La Brèche-Sèche. Nos réserves d\u2019or sont maigres, mais le Nexus canalise ' +
      'assez de Mana et d\u2019Énergie pour soutenir vos sorts. Surveillez la jauge de Menace : si elle grimpe trop vite, ' +
      'les radars d\u2019Ouroboros perceront notre brouillage.',
    next: 'prologue-inspection',
  },
  {
    id: 'prologue-inspection',
    speaker: 'Kael',
    text:
      'Chaque salle a un coût d\u2019entretien. Consultez toujours le bilan prévisionnel avant de clore la journée, ' +
      'ou vous vous réveillerez les coffres vides. Pour ce soir, nos défenses sont en place. Terminez la journée quand vous êtes prêt.',
    next: null,
  },
  {
    id: 'prologue-trap',
    speaker: 'Kael',
    text:
      'Il a mordu à l\u2019hameçon ! Votre piège d\u2019entrée se déclenche avant même qu\u2019il ne puisse dégainer.',
    next: null,
  },
  {
    id: 'prologue-corridor',
    speaker: 'Kael',
    text:
      'Il est blessé, mais il continue de descendre vers le second palier où attend notre créature. ' +
      'Préparez-vous à intervenir depuis le Nexus.',
    next: null,
  },
  {
    id: 'prologue-battle',
    speaker: 'Kael',
    text:
      'Regardez votre projection dans le Nexus, Seigneur. Vous n\u2019avez pas de points de vie : tant que nos défenses ' +
      'tiennent, l\u2019ennemi ne peut pas vous atteindre. Et votre esprit frappe toujours en premier. Lancez un sort, ' +
      'donnez un ordre à nos troupes, puis terminez votre tour.',
    next: null,
  },
  {
    id: 'prologue-report',
    speaker: 'Sœur Sylas',
    text:
      'Le calme retombe sur La Brèche-Sèche. Votre Cicatrice a absorbé l\u2019essence résiduelle de l\u2019intrus… ' +
      'mais regardez ce qu\u2019il portait sur lui : une carte menant droit jusqu\u2019ici, tracée à l\u2019encre de Kuro-Eden. ' +
      'Quelqu\u2019un attire délibérément ces proies vers votre donjon.',
    next: 'prologue-choice',
  },
  {
    id: 'prologue-choice',
    speaker: 'Sœur Sylas',
    text:
      'Nous avons survécu à la première nuit, mais ce n\u2019est qu\u2019un début. Comment devons-nous agir face à cette ' +
      'mystérieuse « bienfaitrice » qui nous envoie des intrus ?',
    next: 'prologue-abduction',
    choices: [
      {
        id: 'pragmatic',
        label: 'Exploiter cette manne. Préparons des pièges plus mortels pour récolter leurs essences.',
        flag: 'FLAG_PRAGMATIC_LORD',
      },
      {
        id: 'investigate',
        label: 'Rester sur nos gardes. Inspectons chaque cadavre pour découvrir qui nous manipule.',
        flag: 'FLAG_INVESTIGATE_SISTER',
      },
    ],
  },
  {
    id: 'prologue-abduction',
    speaker: 'Sœur Sylas',
    text:
      'Kael ! … Ne sortez pas, Seigneur. Cette ombre a laissé la même trace d\u2019encre que la carte. ' +
      'Elle disait votre nom en s\u2019éloignant. Nous récupérerons ce qui nous appartient — mais la nuit prochaine, ' +
      'ce sera nous qui frapperons.',
    next: null,
  },
];

export const PROLOGUE_STEPS: Readonly<Record<string, NarrativeStep>> = Object.fromEntries(
  STEPS.map((step) => [step.id, step]),
);
