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
  id: string;
  label: string;
  flag: string;
  next?: string;
}

export interface NarrativeStep {
  id: string;
  speaker: string;
  text: string;
  next: string | null;
  choices?: readonly NarrativeChoice[];
  mode?: 'cinematic' | 'dialogue' | 'contextual';
  objective?: 'trap' | 'monster' | 'defenses' | 'night' | 'reconstruction';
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

export const V04_FIRST_STEP = "I01";
const V04_STEPS: readonly NarrativeStep[] = [
  {"id":"I01","speaker":"","text":"Depuis des siècles, le monde est déchiré.","next":"I02","mode":"cinematic"},
  {"id":"I02","speaker":"","text":"Les clans se disputent le sang et les territoires. Les sectes promettent le salut au prix de la liberté. Des entités anciennes observent les ambitions des mortels.","next":"I03","mode":"cinematic"},
  {"id":"I03","speaker":"","text":"Les alliances se forment. Les serments se brisent. Les royaumes s'effondrent. Mais une loi demeure : la force décide.","next":"I04","mode":"cinematic"},
  {"id":"I04","speaker":"Second frère","text":"Depuis quand as-tu besoin de me vaincre pour prouver ta valeur ?","next":"I05","mode":"cinematic"},
  {"id":"I05","speaker":"Premier frère","text":"Depuis que j'ai compris que notre égalité était une condamnation.","next":"I06","mode":"cinematic"},
  {"id":"I06","speaker":"Second frère","text":"Nous avons reçu le même pouvoir. Nous aurions pu changer les choses ensemble.","next":"I07","mode":"cinematic"},
  {"id":"I07","speaker":"Premier frère","text":"Ensemble ? Toujours partager. Toujours être comparé. Toujours être la moitié de quelque chose.","next":"I08","mode":"cinematic"},
  {"id":"I08","speaker":"","text":"Chaque technique trouve son équivalent. Chaque attaque rencontre une défense familière.","next":"I09","mode":"cinematic"},
  {"id":"I09","speaker":"Second frère","text":"Tu me connais aussi bien que je te connais. Ce combat ne mènera nulle part.","next":"I10","mode":"cinematic"},
  {"id":"I10","speaker":"Premier frère","text":"C'était vrai autrefois.","next":"I11","mode":"cinematic"},
  {"id":"I11","speaker":"","text":"Plusieurs énergies distinctes se manifestent. Elles semblent incompatibles, pourtant elles obéissent à une seule volonté.","next":"I12","mode":"cinematic"},
  {"id":"I12","speaker":"Second frère","text":"Comment est-ce possible ?","next":"I13","mode":"cinematic"},
  {"id":"I13","speaker":"Premier frère","text":"J'ai obtenu le pouvoir de ne plus être ton égal. Pendant que tu défendais ce que nous étions, j'ai appris à devenir autre chose.","next":"I14","mode":"cinematic"},
  {"id":"I14","speaker":"","text":"Sa défense cède. La lame lui transperce le cœur.","next":"I15","mode":"cinematic"},
  {"id":"I15","speaker":"Premier frère","text":"Tu n'étais pas mon frère. Tu étais ma limite.","next":"I16","mode":"cinematic"},
  {"id":"I16","speaker":"","text":"","next":"I17","mode":"cinematic"},
  {"id":"I17","speaker":"Assemblée","text":"Seigneur, tous attendent votre décision.","next":"I18","mode":"cinematic"},
  {"id":"I18","speaker":"Souverain","text":"Qu'ils attendent.","next":"I19","mode":"cinematic"},
  {"id":"I19","speaker":"","text":"Une douleur le traverse. Sa main se crispe. Les voix deviennent lointaines.","next":"I20","mode":"cinematic"},
  {"id":"I20","speaker":"Assemblée","text":"Seigneur ?","next":"I21","mode":"cinematic"},
  {"id":"I21","speaker":"Souverain","text":"Impossible…","next":"I22","mode":"cinematic"},
  {"id":"I22","speaker":"","text":"","next":"I23","mode":"cinematic"},
  {"id":"I23","speaker":"Femme inconnue","text":"Reste avec moi. Je t'en supplie.","next":"I24","mode":"cinematic"},
  {"id":"I24","speaker":"","text":"Tu essaies de parler. Aucun son ne sort de ta bouche.","next":"I25","mode":"cinematic"},
  {"id":"I25","speaker":"Femme inconnue","text":"Je ne te laisserai pas mourir. Pas toi aussi.","next":"I26","mode":"cinematic"},
  {"id":"I26","speaker":"Femme inconnue","text":"S'il le faut… je suis prête à sacrifier le…","next":"I27","mode":"cinematic"},
  {"id":"I27","speaker":"","text":"","next":"A01","mode":"cinematic"},
  {"id":"A01","speaker":"","text":"Une douleur lancinante traverse ton crâne. La pierre est froide. Tu portes la main à ta poitrine.","next":"A02","mode":"dialogue"},
  {"id":"A02","speaker":"","text":"Une cicatrice. Quelque chose aurait dû se trouver là. Tu en ressens encore l'absence.","next":"A03","mode":"dialogue"},
  {"id":"A03","speaker":"La Voix","text":"Enfin… Tu m'entends ?","next":"A04","mode":"dialogue"},
  {"id":"A04","speaker":"La Voix","text":"Ne panique pas. Tu es en sécurité… pour le moment.","next":"Q01","mode":"dialogue"},
  {"id":"A05","speaker":"La Voix","text":"Quelqu'un qui refuse de te perdre. Pour le reste, il faudra attendre.","next":"Q01","mode":"dialogue"},
  {"id":"A06","speaker":"La Voix","text":"Helliyard. Un domaine oublié, enfoui dans la Brèche-Sèche. Il n'est plus que l'ombre de ce qu'il était.","next":"Q01","mode":"dialogue"},
  {"id":"A07","speaker":"La Voix","text":"Une partie de toi a disparu. Le vide qu'elle a laissé semble capable d'accueillir autre chose.","next":"Q01","mode":"dialogue"},
  {"id":"A08","speaker":"La Voix","text":"Je l'ignore. Ne cherche pas à redevenir celui que tu étais. Apprends d'abord à survivre.","next":"Q01","mode":"dialogue"},
  {"id":"A09","speaker":"La Voix","text":"Très bien. Je resterai silencieuse autant que possible. Mais la nuit approche.","next":"A10","mode":"dialogue"},
  {"id":"A10","speaker":"La Voix","text":"Je peux t'apprendre à défendre cet endroit. Ou tu peux te débrouiller seul.","next":"Q02","mode":"dialogue"},
  {"id":"A11","speaker":"La Voix","text":"Commençons par le cœur du domaine. Tant qu'il subsiste, tu as encore un avenir.","next":"T01","mode":"dialogue"},
  {"id":"A12","speaker":"La Voix","text":"Très bien. Avant de partir, il reste une chose à faire : retrouver une identité.","next":"F01","mode":"dialogue"},
  {"id":"T01","speaker":"La Voix","text":"Regarde le Nexus. Il tient encore. Si son cœur disparaît, ce refuge ne pourra plus te protéger.","next":"T02","mode":"contextual"},
  {"id":"T02","speaker":"La Voix","text":"Il reste quelques réserves. Consulte-les : l'or, les matériaux, le mana et l'énergie ne sont pas interchangeables.","next":"T03","mode":"contextual"},
  {"id":"T03","speaker":"La Voix","text":"Le domaine a un coût. Ne construis pas plus que tu ne peux entretenir. Le masque nous dissimule encore, mais il faudra surveiller la Menace.","next":"T04","mode":"contextual"},
  {"id":"T04","speaker":"La Voix","text":"Plusieurs anciennes installations subsistent dans ces ruines. Choisis une salle de pièges à remettre en service.","next":"T05","mode":"contextual","objective":"trap"},
  {"id":"T05","speaker":"La Voix","text":"Bien. Si quelqu'un franchit cette première défense, il nous en faudra une seconde.","next":"T06","mode":"contextual"},
  {"id":"T06","speaker":"La Voix","text":"Concentre-toi sur ta Cicatrice. Elle semble répondre à ta volonté. Choisis la créature que tu souhaites invoquer dans l'autre salle.","next":"T07","mode":"contextual","objective":"monster"},
  {"id":"T07","speaker":"La Voix","text":"Elle t'obéit… Je ne m'attendais pas à cela. Garde-la en vie si tu le peux.","next":"T08","mode":"contextual"},
  {"id":"T08","speaker":"La Voix","text":"Ta Cicatrice réagit de plusieurs façons. Examine les capacités disponibles. Elles ne sont peut-être que temporaires.","next":"T09","mode":"contextual"},
  {"id":"T09","speaker":"La Voix","text":"La journée s'achève. Vérifie tes défenses et tes réserves avant de laisser venir la nuit.","next":"T10","mode":"contextual","objective":"defenses"},
  {"id":"T10","speaker":"La Voix","text":"Je resterai avec toi. Quand tu seras prêt, termine la journée.","next":null,"mode":"contextual","objective":"night"},
  {"id":"F01","speaker":"La Voix","text":"Il est temps de choisir qui tu souhaites devenir.","next":"Q03","mode":"dialogue"},
  {"id":"F02","speaker":"La Voix","text":"Quelqu'un d'important pour moi. Cela ne doit pas décider de ton avenir.","next":"F05","mode":"dialogue"},
  {"id":"F03","speaker":"La Voix","text":"Alors tu décideras de ce que tu veux en faire.","next":"F05","mode":"dialogue"},
  {"id":"F04","speaker":"La Voix","text":"Dans ce cas, je serai là pour voir ce que tu deviendras.","next":"F05","mode":"dialogue"},
  {"id":"F05","speaker":"La Voix","text":"Commence par ton nom. Choisis aussi le portrait sous lequel tu veux être reconnu.","next":"F06","mode":"contextual","objective":"reconstruction"},
  {"id":"F06","speaker":"La Voix","text":"Il reste peut-être des traces de ton passé. Observe ces origines.","next":"F07","mode":"contextual","objective":"reconstruction"},
  {"id":"F07","speaker":"La Voix","text":"Ton héritage influencera tes premières capacités. Il ne décidera pas de tout ton avenir.","next":"F08","mode":"dialogue"},
  {"id":"F08","speaker":"La Voix","text":"Répartis ce qu'il te reste de force. Certains dons viennent de ton héritage ; les autres choix t'appartiennent.","next":"F09","mode":"dialogue"},
  {"id":"F09","speaker":"La Voix","text":"Cette blessure est aussi une porte. Apprends à reconnaître ses limites.","next":"F10","mode":"contextual","objective":"reconstruction"},
  {"id":"F10","speaker":"La Voix","text":"Choisis la difficulté du chemin qui t'attend.","next":"F11","mode":"contextual","objective":"reconstruction"},
  {"id":"F11","speaker":"La Voix","text":"Es-tu prêt ? Ce que tu étais ne t'oblige pas à rester le même.","next":"Q04","mode":"dialogue"},
  {"id":"F12","speaker":"La Voix","text":"Alors commence ton histoire.","next":"F13","mode":"dialogue"},
  {"id":"F13","speaker":"","text":"ROYAUME DÉCHU. Chapitre I : Un royaume sans souverain.","next":null,"mode":"dialogue"},
  {"id":"Q04","speaker":"La Voix","text":"","next":null,"mode":"dialogue","choices":[{"id":"confirm","label":"Confirmer ma reconstruction","flag":"V04_CONFIRM","next":"F12"},{"id":"review","label":"Revoir mes choix","flag":"V04_REVIEW","next":"F05"}]},
  {"id":"Q01","speaker":"La Voix","text":"","next":null,"mode":"dialogue","choices":[{"id":"identity","label":"Qui es-tu ?","next":"A05","flag":"V04_ANSWER_identity"},{"id":"location","label":"Où suis-je ?","next":"A06","flag":"V04_ANSWER_location"},{"id":"scar","label":"Qu'est-ce que cette cicatrice ?","next":"A07","flag":"V04_ANSWER_scar"},{"id":"power","label":"Puis-je retrouver ma puissance ?","next":"A08","flag":"V04_ANSWER_power"},{"id":"silence","label":"Laisse-moi tranquille.","next":"A09","flag":"V04_ANSWER_silence"},{"id":"proceed","label":"Que dois-je faire ?","next":"A10","flag":"V04_ANSWER_proceed"}]},
  {"id":"Q02","speaker":"La Voix","text":"","next":null,"mode":"dialogue","choices":[{"id":"learn","label":"Guide-moi.","next":"A11","flag":"V04_ANSWER_learn"},{"id":"skip","label":"Je saurai me débrouiller.","next":"A12","flag":"V04_ANSWER_skip"}]},
  {"id":"Q03","speaker":"La Voix","text":"","next":null,"mode":"dialogue","choices":[{"id":"answer0","label":"Qui étais-je auparavant ?","next":"F02","flag":"V04_ANSWER_0"},{"id":"answer1","label":"Et si je retrouve mes souvenirs ?","next":"F03","flag":"V04_ANSWER_1"},{"id":"answer2","label":"Je préfère repartir de zéro.","next":"F04","flag":"V04_ANSWER_2"}]},
  {"id":"R01","speaker":"La Voix","text":"Quelqu'un approche. Observe son trajet.","next":null,"mode":"contextual"},
  {"id":"R02","speaker":"La Voix","text":"Le piège a fonctionné. Regarde les conséquences de son déclenchement.","next":null,"mode":"contextual"},
  {"id":"R03","speaker":"La Voix","text":"Il a franchi notre première défense. Prépare-toi à la suite.","next":null,"mode":"contextual"},
  {"id":"R04","speaker":"La Voix","text":"Il avance vers la prochaine salle. Nos défenses doivent tenir.","next":null,"mode":"contextual"},
  {"id":"R05","speaker":"La Voix","text":"Tu interviens depuis le Nexus. Observe les tours et les capacités disponibles.","next":null,"mode":"contextual"},
  {"id":"R06","speaker":"La Voix","text":"Cette énergie t'a répondu. Surveille ce qu'elle te coûte.","next":null,"mode":"contextual"},
  {"id":"R07","speaker":"La Voix","text":"Ne force pas. Vérifie ta cible, tes ressources et les conditions du pouvoir.","next":null,"mode":"contextual"},
  {"id":"R08","speaker":"La Voix","text":"Lorsque tu as terminé tes actions, laisse le combat se poursuivre.","next":null,"mode":"contextual"},
  {"id":"R09","speaker":"La Voix","text":"Le calme revient. Tu as survécu à cette invasion.","next":"R13","mode":"contextual"},
  {"id":"R10","speaker":"La Voix","text":"Nous avons perdu cette confrontation. Le domaine tient encore.","next":"R13","mode":"contextual"},
  {"id":"R11","speaker":"La Voix","text":"Ne ferme pas les yeux. Il reste quelque chose à sauver.","next":null,"mode":"contextual"},
  {"id":"R12","speaker":"La Voix","text":"Le cœur tient à nouveau. Ce n'est pas une victoire, mais tu peux continuer.","next":"R13","mode":"contextual"},
  {"id":"R13","speaker":"La Voix","text":"Consulte le rapport. Nous devons comprendre ce qui s'est réellement passé.","next":null,"mode":"contextual"},
];

export const PROLOGUE_STEPS: Readonly<Record<string, NarrativeStep>> = Object.fromEntries(
  [...STEPS, ...V04_STEPS].map((step) => [step.id, step]),
);
