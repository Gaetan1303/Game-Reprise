# Simulation régionale

La minute absolue missionMinute est la référence. advanceDomains traite les échéances de déplacement et de livraison, avance chaque Workforce, règle les convois puis les invasions. Les événements simultanés suivent l’ordre des collections. Les décisions de construction sont prises au premier intervalle ou à l’ouverture. Le marqueur resolved évite un second traitement. La nuit suspend la simulation, avec reprise à l’ouverture. La clôture applique le même entretien et la récupération des défenseurs.

Les ordres et les rencontres utilisent les identifiants locaux. Les actions manuelles suspendent la gestion pendant l’invasion. Le délai des missions du héros est résolu par les services historiques. La synchronisation de toutes les échéances intermédiaires entre missions et domaines reste partielle.
