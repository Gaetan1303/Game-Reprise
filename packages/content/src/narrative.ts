/**
 * Prologue narrative sequence (*Royaume Déchu*).
 *
 * Each step is a `NarrativeStep` rendered by the web `NarrativeOverlay`
 * (`apps/web/src/ui/narrative.js`). Steps with `next === null` simply close
 * the overlay when the player confirms; the game engine re-opens later steps
 * through story hooks (see `apps/api/src/gameState.ts`).
 *
 * Tutorial narration uses the Nexus voice. Survivor characters enter through later quests.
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
    speaker: 'Nexus',
    text: "Vous rouvrez les yeux dans les ruines de la Brèche-Sèche. Le rituel a lié votre corps au Nexus. Quinze ans ont passé depuis la Purge des Marches. Malakor croit votre lignée éteinte. Il doit continuer de le croire.",
    next: 'prologue-bastion',
  },
  {
    id: 'prologue-bastion',
    speaker: 'Nexus',
    text: "Helliyard est dissimulé au cœur de la Brèche-Sèche. Les réserves d’or sont maigres, mais le Nexus canalise assez de Mana et d’Énergie pour soutenir vos sorts. Si la Menace grimpe trop vite, les radars d’Ouroboros perceront le brouillage.",
    next: 'prologue-inspection',
  },
  {
    id: 'prologue-inspection',
    speaker: 'Nexus',
    text: "Chaque salle a un coût d’entretien. Consultez le bilan prévisionnel avant de clore la journée, ou vous vous réveillerez les coffres vides. Vos défenses sont en place. Terminez la journée quand vous êtes prêt.",
    next: null,
  },
  {
    id: 'prologue-trap',
    speaker: 'Nexus',
    text: "Le piège d’entrée se déclenche avant même que l’intrus puisse dégainer.",
    next: null,
  },
  {
    id: 'prologue-corridor',
    speaker: 'Nexus',
    text: "Blessé, l’intrus continue de descendre vers le second palier où attend votre créature. Préparez-vous à intervenir depuis le Nexus.",
    next: null,
  },
  {
    id: 'prologue-battle',
    speaker: 'Nexus',
    text: "Votre projection dans le Nexus n’a pas de points de vie : tant que vos défenses tiennent, l’ennemi ne peut pas vous atteindre. Votre esprit frappe toujours en premier. Lancez un sort, donnez un ordre à vos troupes, puis terminez votre tour.",
    next: null,
  },
  {
    id: 'prologue-report',
    speaker: 'Nexus',
    text: "Le calme retombe sur la Brèche-Sèche. Votre Cicatrice a absorbé l’essence résiduelle de l’intrus. Il portait une carte menant droit jusqu’ici, tracée à l’encre de Kuro-Eden. Quelqu’un attire délibérément ces proies vers votre donjon.",
    next: 'prologue-choice',
  },
  {
    id: 'prologue-choice',
    speaker: 'Nexus',
    text: "Comment agir face à cette mystérieuse bienfaitrice qui semble envoyer des intrus vers votre donjon ?",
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
        flag: 'FLAG_INVESTIGATE_SOURCE',
      },
    ],
  },
  {
    id: 'prologue-abduction',
    speaker: 'Nexus',
    text: "Une ombre s’éloigne après avoir laissé la même trace d’encre que la carte. Vous savez désormais que quelqu’un attire ces intrus. La suite dépendra de vos décisions.",
    next: null,
  },
];

export const PROLOGUE_STEPS: Readonly<Record<string, NarrativeStep>> = Object.fromEntries(
  STEPS.map((step) => [step.id, step]),
);
