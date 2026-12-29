export interface TsunadeChoiceDefinition {
  id: string;
  label: string;
  next: string;
  minutes: number;
  clue?: string;
  decision?: readonly [string, string | boolean];
  kind: 'expression' | 'relationship' | 'tactical' | 'structural';
}

export interface TsunadeNodeDefinition {
  id: string;
  chapter: 1 | 2 | 3 | 4 | 5 | 6;
  speaker: string;
  line: string;
  objective: string;
  choices: readonly TsunadeChoiceDefinition[];
}

/** Content only: stable node and choice IDs are stored in the save, never labels. */
export const TSUNADE_SCENARIO: Readonly<Record<string, TsunadeNodeDefinition>> = {
  'ch1.tavern': {
    id: 'ch1.tavern', chapter: 1, speaker: 'Tsunade',
    line: 'La taverne sent la bière brune et le bois mouillé. Tsunade fait glisser une carte sous son verre, puis te sourit comme si tu venais d’arriver au meilleur moment. « Une série de malchance. Rien qu’un peu de patience ne puisse réparer. »',
    objective: 'Comprendre ce que Tsunade cache derrière sa mauvaise série.',
    choices: [
      { id: 'tsunade.c1.ask-losses', label: '« Depuis combien de temps tu perds ? »', next: 'ch1.losses', minutes: 5, kind: 'relationship' },
      { id: 'tsunade.c1.observe', label: 'Observer la table et les joueurs', next: 'ch1.observed', minutes: 10, clue: 'table-pattern', kind: 'tactical' },
      { id: 'tsunade.c1.play', label: 'Accepter une petite partie avec elle', next: 'ch1.cards', minutes: 15, decision: ['playedTavernCards', true], kind: 'tactical' },
      { id: 'tsunade.c1.leave', label: 'Lui laisser le temps et revenir plus tard', next: 'ch1.tavern', minutes: 0, decision: ['gaveSpace', true], kind: 'expression' },
    ],
  },
  'ch1.losses': {
    id: 'ch1.losses', chapter: 1, speaker: 'Tsunade',
    line: '« Depuis ? » Son rire arrive une seconde trop tard. Elle ramasse ses cartes. « Tu poses les questions comme un percepteur. » Puis son regard revient vers la porte du sous-sol.',
    objective: 'Laisser Tsunade choisir ce qu’elle est prête à dire.',
    choices: [
      { id: 'tsunade.c1.press-gently', label: '« Je ne te demande pas de régler ça ce soir. »', next: 'ch1.tavern', minutes: 5, clue: 'losses-ongoing', decision: ['trustedTsunade', true], kind: 'relationship' },
      { id: 'tsunade.c1.ask-dealer', label: 'Demander à la tavernière qui organise les parties', next: 'ch2.inquiry', minutes: 10, clue: 'underground-games', kind: 'tactical' },
    ],
  },
  'ch1.observed': {
    id: 'ch1.observed', chapter: 1, speaker: 'narration',
    line: 'Les mises ne suivent pas les cartes. À chaque fois que Tsunade hésite, le croupier ramasse les jetons avant même la fin du tour. Elle connaît la règle. Elle a l’air de connaître aussi le piège.',
    objective: 'Décider si tu lui en parles ou si tu cherches une preuve.',
    choices: [
      { id: 'tsunade.c1.tell-observation', label: 'Lui dire ce que tu as remarqué', next: 'ch1.tavern', minutes: 5, decision: ['sharedTablePattern', true], kind: 'relationship' },
      { id: 'tsunade.c1.ask-taverniere', label: 'Interroger la tavernière discrètement', next: 'ch2.inquiry', minutes: 10, clue: 'underground-games', kind: 'tactical' },
    ],
  },
  'ch1.cards': {
    id: 'ch1.cards', chapter: 1, speaker: 'Tsunade',
    line: 'Elle te bat d’un point, puis prétend que tu l’as laissée gagner. En rassemblant les cartes, tu aperçois une marque à l’encre sur l’une d’elles : trois petits traits qui ressemblent à un plan de rues.',
    objective: 'Garder l’indice ou demander à Tsunade ce qu’il signifie.',
    choices: [
      { id: 'tsunade.c1.keep-mark', label: 'Mémoriser la marque sans insister', next: 'ch2.inquiry', minutes: 0, clue: 'marked-card', kind: 'tactical' },
      { id: 'tsunade.c1.ask-mark', label: 'Lui montrer la carte', next: 'ch2.inquiry', minutes: 5, clue: 'marked-card', decision: ['askedAboutMark', true], kind: 'relationship' },
    ],
  },
  'ch2.inquiry': {
    id: 'ch2.inquiry', chapter: 2, speaker: 'narration',
    line: 'La soirée avance. La tavernière essuie le même verre depuis plusieurs minutes. Dehors, un coursier a glissé un billet sous la porte avant de repartir sans regarder derrière lui.',
    objective: 'Recouper les versions avant de confronter Tsunade.',
    choices: [
      { id: 'tsunade.c2.taverniere', label: 'Écouter la tavernière', next: 'ch2.inquiry', minutes: 10, clue: 'taverniere-testimony', kind: 'tactical' },
      { id: 'tsunade.c2.note', label: 'Examiner le billet abandonné', next: 'ch2.inquiry', minutes: 10, clue: 'due-date', kind: 'tactical' },
      { id: 'tsunade.c2.rumor', label: 'Chercher une rumeur dans le quartier', next: 'ch2.inquiry', minutes: 15, clue: 'cartel-rumor', kind: 'tactical' },
      { id: 'tsunade.c2.talk', label: 'Revenir parler à Tsunade', next: 'ch2.reveal', minutes: 5, decision: ['approachedTsunadeAgain', true], kind: 'relationship' },
      { id: 'tsunade.c2.pause', label: 'Suspendre l’enquête pour le moment', next: 'ch2.inquiry', minutes: 0, kind: 'expression' },
    ],
  },
  'ch2.reveal': {
    id: 'ch2.reveal', chapter: 2, speaker: 'Tsunade',
    line: 'Tsunade ne sourit plus. « Cinq cents pièces. Pas pour les cartes : pour le contrat qu’ils ont fait signer quand j’étais malade. L’échéance approche. Je voulais trouver une sortie avant d’en parler à qui que ce soit. »',
    objective: 'Choisir comment vérifier le contrat et trouver une issue.',
    choices: [
      { id: 'tsunade.c2.contract', label: '« Montre-moi le contrat. »', next: 'ch3.lead', minutes: 5, clue: 'debt-500', decision: ['askedForContract', true], kind: 'relationship' },
      { id: 'tsunade.c2.who-profits', label: '« Qui profite de cette dette ? »', next: 'ch3.lead', minutes: 5, clue: 'debt-500', kind: 'tactical' },
      { id: 'tsunade.c2.negotiate', label: '« Je peux t’aider à négocier. »', next: 'ch3.lead', minutes: 5, clue: 'debt-500', decision: ['offeredNegotiation', true], kind: 'relationship' },
      { id: 'tsunade.c2.think', label: '« J’ai besoin de réfléchir. »', next: 'ch3.lead', minutes: 0, clue: 'debt-500', kind: 'expression' },
    ],
  },
  'ch3.lead': {
    id: 'ch3.lead', chapter: 3, speaker: 'narration',
    line: 'Sur le billet, le coursier a laissé le nom d’une arrière-salle des bas-fonds. La marque des cartes correspond à son enseigne. On peut y chercher les livres de comptes ou simplement écouter avant de se montrer.',
    objective: 'Trouver une piste vers l’arrière-salle sans engager d’or.',
    choices: [
      { id: 'tsunade.c3.observe', label: 'Repérer les entrées et les allées venues', next: 'ch3.casino', minutes: 15, clue: 'casino-location', kind: 'tactical' },
      { id: 'tsunade.c3.ask-contact', label: 'Demander une introduction à un contact des bas-fonds', next: 'ch3.casino', minutes: 20, clue: 'casino-location', decision: ['usedUnderworldContact', true], kind: 'tactical' },
      { id: 'tsunade.c3.skip', label: 'Suivre la piste du contrat par les registres publics', next: 'ch4.reveal', minutes: 30, clue: 'contract-copy', decision: ['casinoBypassed', true], kind: 'tactical' },
    ],
  },
  'ch3.casino': {
    id: 'ch3.casino', chapter: 3, speaker: 'narration',
    line: 'Une porte sans enseigne donne sur une salle basse, éclairée au cuivre. On y échange des jetons de la maison, jamais de l’or directement. Tsunade s’arrête au seuil : « On regarde d’abord. On n’est pas obligés de jouer. »',
    objective: 'Observer les tables, jouer aux cartes ou aux dés, ou chercher la comptabilité.',
    choices: [
      { id: 'tsunade.c3.blackjack', label: 'S’asseoir à la table de vingt-et-un (2 jetons)', next: 'ch3.blackjack', minutes: 10, decision: ['casinoChoice', 'blackjack'], kind: 'tactical' },
      { id: 'tsunade.c3.dice', label: 'Tenter le jeu des deux dés (2 jetons)', next: 'ch3.dice', minutes: 10, decision: ['casinoChoice', 'dice'], kind: 'tactical' },
      { id: 'tsunade.c3.observe', label: 'Observer le croupier sans miser', next: 'ch3.casino', minutes: 10, clue: 'dealer-method', kind: 'tactical' },
      { id: 'tsunade.c3.staff-talk', label: 'Parler au personnel de la salle', next: 'ch3.staff', minutes: 5, kind: 'relationship' },
      { id: 'tsunade.c3.ledger', label: 'Chercher le registre des contrats', next: 'ch4.reveal', minutes: 20, clue: 'contract-copy', decision: ['casinoBypassed', true], kind: 'tactical' },
      { id: 'tsunade.c3.leave', label: 'Quitter la salle avec Tsunade', next: 'ch3.lead', minutes: 0, decision: ['leftCasino', true], kind: 'expression' },
    ],
  },
  'ch3.staff': {
    id: 'ch3.staff', chapter: 3, speaker: 'narration',
    line: 'Le croupier compte les jetons sans les regarder, tandis qu’une serveuse surveille les entrées. Ils connaissent les routines de la maison mieux que ses propriétaires.',
    objective: 'Obtenir un témoignage du personnel ou trouver une autre entrée vers les comptes.',
    choices: [
      { id: 'tsunade.c3.staff-croupier', label: 'Demander au croupier comment les contrats circulent', next: 'ch3.staff', minutes: 5, clue: 'dealer-method', decision: ['staffCroupier', true], kind: 'tactical' },
      { id: 'tsunade.c3.staff-serveuse', label: 'Échanger avec la serveuse et proposer une alliance', next: 'ch3.casino-result', minutes: 10, clue: 'staff-testimony', decision: ['staffAlliance', true], kind: 'relationship' },
      { id: 'tsunade.c3.staff-ledger', label: 'Suivre la serveuse jusqu’aux archives', next: 'ch4.reveal', minutes: 15, clue: 'contract-copy', decision: ['casinoBypassed', true], kind: 'tactical' },
      { id: 'tsunade.c3.staff-leave', label: 'Revenir à la table sans mise', next: 'ch3.casino-result', minutes: 0, kind: 'expression' },
    ],
  },
  'ch3.blackjack': {
    id: 'ch3.blackjack', chapter: 3, speaker: 'narration',
    line: 'Vingt-et-un simplifié : les figures valent dix, l’as vaut un ou onze. Le croupier s’arrête à 17. Tu peux demander une carte ou tenir. La mise de deux jetons est déjà engagée ; aucun or n’est en jeu.',
    objective: 'Jouer la manche de vingt-et-un.',
    choices: [
      { id: 'tsunade.c3.hit', label: 'Tirer une carte', next: 'ch3.blackjack', minutes: 2, kind: 'tactical' },
      { id: 'tsunade.c3.stand', label: 'S’arrêter et laisser jouer le croupier', next: 'ch3.casino-result', minutes: 2, kind: 'tactical' },
      { id: 'tsunade.c3.fold', label: 'Abandonner la manche', next: 'ch3.casino-result', minutes: 0, kind: 'expression' },
    ],
  },
  'ch3.dice': {
    id: 'ch3.dice', chapter: 3, speaker: 'narration',
    line: 'Deux dés sont lancés une fois. Tu annonces pair ou impair avant le lancer ; le croupier garde le résultat secret jusqu’à ce que ton choix soit verrouillé. La mise est de deux jetons.',
    objective: 'Verrouiller un pari de dés.',
    choices: [
      { id: 'tsunade.c3.dice-even', label: 'Parier pair', next: 'ch3.casino-result', minutes: 2, kind: 'tactical' },
      { id: 'tsunade.c3.dice-odd', label: 'Parier impair', next: 'ch3.casino-result', minutes: 2, kind: 'tactical' },
      { id: 'tsunade.c3.dice-fold', label: 'Retirer la mise avant le lancer', next: 'ch3.casino', minutes: 0, kind: 'expression' },
    ],
  },
  'ch3.casino-result': {
    id: 'ch3.casino-result', chapter: 3, speaker: 'narration',
    line: 'Le croupier ferme le registre d’un geste sec. Dans la marge, un nom revient à chaque transfert : celui de la femme qui tient les contrats. Tsunade a vu la même chose.',
    objective: 'Décider si vous confrontez la Marraine ou poursuivez la piste du contrat.',
    choices: [
      { id: 'tsunade.c3.meet', label: 'Demander une audience à Kuroba Marraine', next: 'ch4.reveal', minutes: 10, clue: 'marraine-identity', decision: ['casinoMetContact', true], kind: 'structural' },
      { id: 'tsunade.c3.copy', label: 'Copier les numéros du registre puis partir', next: 'ch4.reveal', minutes: 15, clue: 'contract-copy', kind: 'tactical' },
      { id: 'tsunade.c3.replay', label: 'Revenir à une autre table pour une seconde partie', next: 'ch3.casino', minutes: 5, kind: 'tactical' },
      { id: 'tsunade.c3.staff', label: 'Interroger le personnel avant de décider', next: 'ch3.staff', minutes: 5, kind: 'relationship' },
      { id: 'tsunade.c3.leave-result', label: 'Quitter la salle sans autre mise', next: 'ch3.lead', minutes: 0, decision: ['leftCasino', true], kind: 'expression' },
      { id: 'tsunade.c3.refuse', label: 'Refuser de jouer et chercher une autre entrée', next: 'ch4.reveal', minutes: 10, decision: ['refusedCasino', true], kind: 'structural' },
    ],
  },
  'ch4.reveal': {
    id: 'ch4.reveal', chapter: 4, speaker: 'Kuroba Marraine',
    line: 'La porte s’ouvre seulement après que le nom de Tsunade a été prononcé. Kuroba Marraine ne se lève pas. « Vous avez trouvé mon registre. Cela ne vous dit pas encore pourquoi je l’ai gardé. Asseyez-vous ; nous allons parler de ce qui a été signé. »',
    objective: 'Écouter les conditions de la Marraine et préparer une réponse.',
    choices: [
      { id: 'tsunade.c4.contract', label: 'Demander à lire le contrat d’âme', next: 'ch4.negotiation', minutes: 10, clue: 'soul-contract', kind: 'tactical' },
      { id: 'tsunade.c4.account', label: 'Exiger le détail des cinq cents pièces', next: 'ch4.negotiation', minutes: 10, clue: 'debt-ledger', kind: 'tactical' },
      { id: 'tsunade.c4.promise', label: 'Rappeler la promesse faite à Tsunade', next: 'ch4.negotiation', minutes: 5, decision: ['keptPromise', true], kind: 'relationship' },
      { id: 'tsunade.c4.listen', label: 'La laisser exposer son offre', next: 'ch4.negotiation', minutes: 5, kind: 'expression' },
    ],
  },
  'ch4.negotiation': {
    id: 'ch4.negotiation', chapter: 4, speaker: 'Kuroba Marraine',
    line: '« Je ne demande pas votre affection, ni votre obéissance. Je demande que les comptes cessent d’être une arme contre mon quartier. Vous pouvez me contredire. Mais apportez-moi une garantie que je puisse vérifier. »',
    objective: 'Rassembler une garantie et décider qui vous soutiendra.',
    choices: [
      { id: 'tsunade.c4.offer-repayment', label: 'Proposer un échéancier vérifiable', next: 'ch5.confrontation', minutes: 10, decision: ['negotiationOffered', true], kind: 'structural' },
      { id: 'tsunade.c4.ask-allies', label: 'Demander un arbitrage aux factions de la ville', next: 'ch5.confrontation', minutes: 15, decision: ['soughtPoliticalSupport', true], kind: 'tactical' },
      { id: 'tsunade.c4.spy', label: 'Faire vérifier les comptes par les Ombres', next: 'ch5.confrontation', minutes: 20, clue: 'ledger-proof', decision: ['spiedOnCartel', true], kind: 'tactical' },
      { id: 'tsunade.c4.refuse', label: 'Refuser cette offre et partir', next: 'ch5.confrontation', minutes: 0, decision: ['rejectedOffer', true], kind: 'structural' },
    ],
  },
  'ch5.confrontation': {
    id: 'ch5.confrontation', chapter: 5, speaker: 'narration',
    line: 'Le rendez-vous est fixé. La Marraine a accepté que les comptes soient examinés, mais son escorte attend dans la cour. Tsunade reste près de la sortie. « Dis-moi si tu veux que je parte. Je ne resterai que si je le choisis. »',
    objective: 'Choisir une résolution concrète de la dette et de l’emprise du cartel.',
    choices: [
      { id: 'tsunade.c5.support', label: 'Soutenir Tsunade et négocier sa libération', next: 'ch6.epilogue', minutes: 30, decision: ['resolution', 'support'], kind: 'structural' },
      { id: 'tsunade.c5.retake', label: 'Imposer une reprise politique des comptes', next: 'ch6.epilogue', minutes: 45, decision: ['resolution', 'takeover'], kind: 'structural' },
      { id: 'tsunade.c5.dismantle', label: 'Démanteler le cartel par les preuves réunies', next: 'ch6.epilogue', minutes: 60, decision: ['resolution', 'dismantle'], kind: 'structural' },
      { id: 'tsunade.c5.ally', label: 'Accepter l’alliance proposée par Kuroba', next: 'ch6.epilogue', minutes: 30, decision: ['resolution', 'betrayal'], kind: 'structural' },
      { id: 'tsunade.c5.control-casino', label: 'Prendre le contrôle économique de la salle', next: 'ch6.greed', minutes: 60, decision: ['resolution', 'domination'], kind: 'structural' },
      { id: 'tsunade.c5.face-marraine', label: 'Affronter Kuroba dans le combat urbain', next: 'ch5.confrontation', minutes: 10, decision: ['combatAttempted', true], kind: 'structural' },
    ],
  },
  'ch6.greed': {
    id: 'ch6.greed', chapter: 6, speaker: 'Kuroba Marraine',
    line: 'La voie du péché : avarice. Derrière toi, les contrats du casino s’accumulent comme des pièces dans une caisse close. Kuroba te tend le registre : « Tu peux encore refermer cette porte, ou faire de chaque dette un maillon de ta couronne. »',
    objective: 'Décider si le contrôle du casino devient une quête secrète d’avarice.',
    choices: [
      { id: 'tsunade.greed.collect', label: 'Encaisser les contrats du casino', next: 'ch6.greed-ledger', minutes: 10, decision: ['greedStage', 'collect'], kind: 'structural' },
      { id: 'tsunade.greed.refuse', label: 'Refuser la couronne et refermer le registre', next: 'ch6.epilogue', minutes: 0, decision: ['greedRefused', true], kind: 'expression' },
    ],
  },
  'ch6.greed-ledger': {
    id: 'ch6.greed-ledger', chapter: 6, speaker: 'Kuroba Marraine',
    line: 'Les noms des débiteurs se répondent dans le registre. Tu peux lier leurs dettes au casino et rendre cette emprise permanente, ou rendre les comptes à ceux qui les doivent.',
    objective: 'Choisir entre l’emprise économique et la restitution.',
    choices: [
      { id: 'tsunade.greed.bind', label: 'Lier les dettes du cartel au casino', next: 'ch6.greed-crown', minutes: 15, decision: ['greedStage', 'bound'], kind: 'structural' },
      { id: 'tsunade.greed.stop', label: 'Arrêter là et rendre les comptes', next: 'ch6.epilogue', minutes: 5, decision: ['greedRefused', true], kind: 'expression' },
    ],
  },
  'ch6.greed-crown': {
    id: 'ch6.greed-crown', chapter: 6, speaker: 'Kuroba Marraine',
    line: 'La caisse est close et chaque dette porte désormais ton nom. La couronne d’avarice n’attend qu’un dernier geste : sceller les contrats ou les briser.',
    objective: 'Couronner la voie du péché ou y mettre fin.',
    choices: [
      { id: 'tsunade.greed.crown', label: 'Couronner la voie de l’avarice', next: 'ch6.epilogue', minutes: 20, decision: ['greedCrown', true], kind: 'structural' },
      { id: 'tsunade.greed.abandon', label: 'Abandonner la couronne et briser les contrats', next: 'ch6.epilogue', minutes: 0, decision: ['greedRefused', true], kind: 'expression' },
    ],
  },
  'ch6.epilogue': {
    id: 'ch6.epilogue', chapter: 6, speaker: 'narration',
    line: 'À l’aube, la taverne a retrouvé son bruit ordinaire. Le registre, le contrat et les personnes présentes racontent une version différente de la nuit. Rien n’est effacé ; quelque chose, au moins, a changé de mains.',
    objective: 'Voir les conséquences de la décision prise.',
    choices: [],
  },
};
