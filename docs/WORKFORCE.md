# Intendance

Dans Bâtiments et atelier ou Hébergement, choisir Activer l’intendance. L'activation est persistante et prend effet à l'heure courante. Sur les parties sans activation, les commandes historiques restent instantanées. Les actions ordinaires qui consomment du temps, le bouton Avancer d’une heure et la fermeture du jour font avancer le domaine.

## Planning

Une fiche accepte jusqu'à 24 plages entre 08 h et 20 h. Le début est inclus et la fin exclue. Un jour vide répète la plage. La priorité la plus élevée l'emporte, puis la plage ponctuelle, puis l'ordre de saisie. Hors plage, l'intendance choisit un poste. Une occupation impossible peut conduire à un poste de remplacement ou au repos. Les plages personnelles et de déplacement réservent du temps. Le déplacement individuel ne modifie pas la position du héros.

Les postes de collecte, de chantier et de forge sont bornés par les infrastructures. Les priorités d'ordres départagent les travaux, avec ordre d'arrivée en cas d'égalité. Les besoins de soins passent avant le travail automatique. Une demande explicite peut privilégier un métier. Le calcul utilise les aptitudes, les rangs et les points. Une formation transmet des XP supplémentaires si un spécialiste travaille dans la discipline. Le service soutient une personne au repos, l'intendance augmente la capacité de chantier du jour et une garde accomplie en fin de journée rejoint la défense. Les contrats et les missions restent prioritaires.

La collecte extérieure utilise la mission gather. La plage Exploration doit couvrir sa durée, l'agent doit être éligible et le budget doit couvrir son coût. Le budget est un plafond de dépense, sans prélèvement anticipé. Les autres missions restent accessibles depuis le panneau existant.

## Temps et événements

La résolution part de la dernière minute absolue traitée et s'arrête aux changements de plage, échéances de mission ou d'opération spirituelle, seuils de fatigue et travaux terminés. Le moteur conserve les fractions entières. Les raids utilisent leurs propres tours. Au matin, la résolution repart à l'ouverture. Le journal de ville contient les transitions, collectes groupées, soins, formations, maintenances et rangs.

## Commandes

Les mutations d'intendance utilisent la version du donjon et le reçu commandId. workforce-enable active le système. workforce-wait consomme une heure au maximum. workforce-schedule remplace les plages d'un slaveId. workforce-point dépense un point de métier. workforce-policy règle la priorité et le budget restant. workforce-craft réserve un lot. workforce-order accepte pause, resume, cancel et priority sur un orderId. Les commandes historiques de construction utilisent les mêmes devis en mode progressif.
