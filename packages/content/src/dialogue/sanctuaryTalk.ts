/**
 * Échanges du Sanctuaire : ce que le héros dit, et ce que la Sœur lui répond, selon ce qu'il vient d'y faire.
 *
 * La Sœur est la présence qui accompagne le héros depuis le Premier Éveil (« quelqu'un qui refuse de te perdre »).
 * Son identité reste privée : elle n'a pas de nom, ne dit jamais ce que le héros était, et ne l'appelle par aucun
 * lien de parenté. Son étiquette d'interlocutrice est la seule chose à changer pour la renommer.
 *
 * Tout est dérivé de l'état au moment d'afficher : rien n'est ajouté à la sauvegarde.
 */
import { stablePick } from './stableRoll.js';

export const SISTER_SPEAKER = 'La Sœur';

export type SanctuaryScene =
  | 'enter-first' | 'enter' | 'waiting' | 'fragmented'
  | 'configure' | 'configure-failed' | 'ritual' | 'analyze' | 'evolve'
  | 'assimilate-success' | 'assimilate-partial' | 'assimilate-incomplete' | 'reset-talent';

export type CoherenceBand = 'low' | 'mid' | 'high';

export function coherenceBand(coherence: number): CoherenceBand {
  return coherence < 40 ? 'low' : coherence < 80 ? 'mid' : 'high';
}

/**
 * Début de chaque rapport écrit par `apps/api/src/game/soul/sanctuary.ts`, dans l'ordre d'examen.
 * `sanctuaryTalk.test.ts` relit le code source de ce fichier : un nouveau rapport sans entrée ici fait échouer les tests.
 */
export const SOUL_REPORT_SCENES: readonly (readonly [prefix: string, scene: SanctuaryScene])[] = [
  ['Reconfiguration interrompue', 'configure-failed'],
  ['Reconfiguration accomplie', 'configure'],
  ['Stabilisation interrompue', 'configure-failed'],
  ['Rituel accompli', 'ritual'],
  ['Analyse terminée', 'analyze'],
  ['Évolution accomplie', 'evolve'],
  ['Assimilation réussie', 'assimilate-success'],
  ['Assimilation partielle', 'assimilate-partial'],
  ['Assimilation incomplète', 'assimilate-incomplete'],
  ['Talents réinitialisés', 'reset-talent'],
];

export function classifySoulReport(report: string): SanctuaryScene | null {
  return SOUL_REPORT_SCENES.find(([prefix]) => report.startsWith(prefix))?.[1] ?? null;
}

export interface SanctuaryFacts {
  readonly report: string;
  /** Fragmentation en cours (dette de l'âme). */
  readonly fragmented: boolean;
  /** Un rituel ou une opération d'assimilation est en cours. */
  readonly busy: boolean;
  /** Le héros n'a encore rien fait au Sanctuaire. */
  readonly untouched: boolean;
}

/** Priorité : fragmentation, puis attente d'un rituel, puis dernier rapport, puis simple visite. */
export function sanctuaryScene(facts: SanctuaryFacts): SanctuaryScene {
  if (facts.fragmented) return 'fragmented';
  if (facts.busy) return 'waiting';
  return classifySoulReport(facts.report) ?? (facts.untouched ? 'enter-first' : 'enter');
}

export interface SanctuaryExchange {
  readonly id: string;
  readonly scene: SanctuaryScene;
  /** Sans bande : valable pour toute cohérence. */
  readonly coherence?: CoherenceBand;
  readonly hero: string;
  /** Réplique de la Sœur ; absente = le héros parle seul. */
  readonly sister?: string;
}

const x = (id: string, scene: SanctuaryScene, hero: string, sister?: string, coherence?: CoherenceBand): SanctuaryExchange =>
  ({ id: `sanctuary-${id}`, scene, hero, ...(sister === undefined ? {} : { sister }), ...(coherence === undefined ? {} : { coherence }) });

export const SANCTUARY_EXCHANGES: readonly SanctuaryExchange[] = Object.freeze([
  // --- Premières visites -------------------------------------------------------------------------
  x('first-1', 'enter-first', 'Le Sanctuaire est silencieux. Je ne sais pas encore ce que je dois y chercher.', '« Rien, pour l’instant. Habitue-toi à l’air d’abord. Ce lieu te répondra quand tu lui poseras une vraie question. »'),
  x('first-2', 'enter-first', 'Ici, la cicatrice me tire moins. Comme si la pierre savait ce qui me manque.', '« La pierre ne sait rien. Mais elle se souvient. C’est suffisant pour commencer. »'),
  x('first-3', 'enter-first', 'Tout est à faire, n’est-ce pas ?', '« Tout. Et tu as le temps, c’est le seul luxe que je puisse te promettre. »'),
  // --- Retours -----------------------------------------------------------------------------------
  x('enter-1', 'enter', 'Me revoilà. Le calme du lieu fait du bien.', '« Tu viens plus souvent. Bon signe. »'),
  x('enter-2', 'enter', 'Qu’est-ce qui mérite mon attention aujourd’hui ?', '« Ce que tu repousses depuis hier. Tu le sais déjà. »'),
  x('enter-low', 'enter', 'Je sens que quelque chose se défait en moi.', '« Pas encore trop tard. Reviens à ce qui te tient : la cohérence se rattrape, pas le temps. »', 'low'),
  x('enter-high', 'enter', 'Tout s’aligne. Pour une fois, rien ne tire de travers.', '« Savoure-le. Et n’en conclus pas que tu peux aller plus vite. »', 'high'),
  x('enter-3', 'enter', 'Je ne dirai pas que je suis serein. Mais je ne suis plus perdu.', '« C’est un bon début de sérénité. »'),
  // --- Attente et fragmentation ------------------------------------------------------------------
  x('wait-1', 'waiting', 'Le rituel suit son cours. Il n’y a plus qu’à attendre.', '« Attendre est une façon d’agir. Ne la sous-estime pas. »'),
  x('wait-2', 'waiting', 'Je sens le travail se faire en moi, très lentement.', '« Ne le presse pas. Ce qui est pressé se brise. »'),
  x('wait-3', 'waiting', 'Je devrais peut-être sortir. Quelqu’un va me réclamer.', '« Va. Ce qui est lancé se terminera sans toi. Mais reviens vite. »'),
  x('frag-1', 'fragmented', 'Je suis… éparpillé. Les pensées ne tiennent pas ensemble.', '« Respire. Ramène la charge sous la capacité, puis stabilise la Cicatrice. Rien d’autre ne compte maintenant. »'),
  x('frag-2', 'fragmented', 'J’ai voulu porter trop. Maintenant, tout porte sur moi.', '« On a tous une limite. Le courage, c’est de la reconnaître avant qu’elle ne te reconnaisse. »'),
  x('frag-3', 'fragmented', 'Ne me dis pas que c’était évitable.', '« Je ne le dirai pas. Je dirai seulement que ce n’est pas fini. »'),
  // --- Reconfiguration ---------------------------------------------------------------------------
  x('configure-1', 'configure', 'La nouvelle disposition tient. Je la sens se mettre en place.', '« Elle tiendra tant que tu ne lui demandes pas l’impossible. »'),
  x('configure-2', 'configure', 'Un pouvoir de moins, un autre plus net. C’est un échange honnête.', '« Honnête, oui. Aucun pouvoir n’est gratuit, même celui qu’on range. »'),
  x('configure-3', 'configure', 'C’est fait. Je me sens plus léger.', '« Léger, ou plus vide ? Vérifie avant de t’en féliciter. »'),
  x('configure-failed-1', 'configure-failed', 'Le travail a été interrompu. Tout est à recommencer.', '« Recommence, avec plus de marge. »'),
  x('configure-failed-2', 'configure-failed', 'Je n’ai rien perdu, au moins ?', '« Rien d’irréparable. Ce soir seulement, l’orgueil. »'),
  // --- Rituels, analyse, évolution ---------------------------------------------------------------
  x('ritual-1', 'ritual', 'Le rituel est achevé. Je n’ai plus à y penser.', '« Tu y penseras encore. Mais plus avec la même peur. »'),
  x('ritual-2', 'ritual', 'Qu’est-ce que cela a changé, exactement ?', '« Ça se verra aux prochains pas, pas aujourd’hui. »'),
  x('analyze-1', 'analyze', 'L’analyse est terminée. Je commence à comprendre ce qui vit dans cette altération.', '« Comprendre ne veut pas dire guérir. Mais c’est la moitié du chemin. »'),
  x('analyze-2', 'analyze', 'Un nom, enfin. Une chose nommée fait moins peur.', '« Elle fait aussi moins de bruit. Profites-en. »'),
  x('evolve-1', 'evolve', 'Quelque chose a changé de forme en moi. Je n’aurais pas su dire quoi.', '« Moi non plus, et pourtant je le vois. Tu es un peu plus toi-même. »'),
  x('evolve-2', 'evolve', 'L’évolution s’est faite sans heurt. J’avais préparé le pire.', '« C’est tout ce qu’un bon travail demande : qu’on ait préparé le pire. »'),
  // --- Assimilation ------------------------------------------------------------------------------
  x('assim-ok-1', 'assimilate-success', 'Le fragment s’est fondu en moi. Je le sens déjà répondre.', '« Il répondra à ta voix, tant que tu l’écoutes en retour. »'),
  x('assim-ok-2', 'assimilate-success', 'Réussi. J’ai presque honte d’avoir douté.', '« Douter t’a gardé prudent. Garde un peu de honte, elle est utile. »'),
  x('assim-ok-high', 'assimilate-success', 'Tout s’est joint sans effort. C’est presque inquiétant.', '« Reste inquiet, alors. Ça te servira la prochaine fois que ça ne se passera pas ainsi. »', 'high'),
  x('assim-ok-low', 'assimilate-success', 'Ça a pris. Je ne sais pas comment, dans l’état où je suis.', '« De justesse. Ne retente pas de sitôt. »', 'low'),
  x('assim-partial-1', 'assimilate-partial', 'Pas tout à fait. Une part du fragment s’est dérobée.', '« Une part du chemin reste faite. La prochaine reprise sera moins longue. »'),
  x('assim-partial-2', 'assimilate-partial', 'J’en ai pris moins que je ne voulais.', '« On n’a jamais pris que ce qu’on pouvait garder. »'),
  x('assim-fail-1', 'assimilate-incomplete', 'Le fragment résiste. Il est toujours là, mais il ne veut pas de moi.', '« Il t’attendra. Mais regarde ta cohérence avant de t’acharner. »'),
  x('assim-fail-low', 'assimilate-incomplete', 'Je n’ai plus assez de moi pour lui faire de la place.', '« Alors fais-en. Repose-toi, mange, parle à quelqu’un. Le reste attendra. »', 'low'),
  x('assim-fail-2', 'assimilate-incomplete', 'Encore raté. Je commence à croire que je ne suis pas fait pour ça.', '« Tu es fait pour apprendre. C’est exactement ce qui se passe. »'),
  // --- Talents -----------------------------------------------------------------------------------
  x('reset-1', 'reset-talent', 'Je repars de zéro pour ces talents. Ça fait étrangement du bien.', '« Défaire pour mieux refaire. Rares sont ceux qui acceptent. »'),
  x('reset-2', 'reset-talent', 'J’espère ne pas le regretter.', '« Tu regretteras peut-être. Tu comprendras sûrement. Ce n’est pas la même chose. »'),
]);

/** Choisit l'échange de la scène, en privilégiant la bande de cohérence quand elle existe. Stable pour une même entrée. */
export function pickSanctuaryExchange(
  scene: SanctuaryScene,
  band: CoherenceBand,
  seed: string | number,
  exchanges: readonly SanctuaryExchange[] = SANCTUARY_EXCHANGES,
): SanctuaryExchange | undefined {
  const ofScene = exchanges.filter((exchange) => exchange.scene === scene);
  const banded = ofScene.filter((exchange) => exchange.coherence === band);
  const general = ofScene.filter((exchange) => exchange.coherence === undefined);
  // Une réplique de sa bande de cohérence passe avant les répliques générales, mais pas toujours (variété).
  const pool = banded.length > 0 && (stablePick([true, true, false], 'band', scene, seed) ?? false) ? banded : general.length > 0 ? general : ofScene;
  return stablePick(pool, 'pick', scene, band, seed);
}
