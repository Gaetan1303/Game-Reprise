/**
 * Point d'exécution commun des commandes envoyées hors des boutons générés
 * depuis les DTO d'actions (createActionButton). Les composants spécialisés
 * conservent leur présentation mais passent par ce pipeline : garde anti
 * double-clic partagée, affichage des erreurs, exploitation du résultat puis
 * actualisation de l'état.
 */
export function createCommandRunner({ showToast, refresh }) {
  let pending = false;

  return async function runCommand(command, { feedback } = {}) {
    if (pending) return null;
    pending = true;
    try {
      let result;
      try {
        result = await command.send();
        if (feedback) {
          const message = feedback(result);
          if (message) showToast(message);
        }
      } catch (error) {
        const message = error instanceof Error ? error.message : 'L’action a échoué.';
        if (error?.status) showToast(message, 'error', { status: error.status });
        else showToast(message, 'error');
        try { await refresh(); } catch { /* la vue courante reste disponible pour réessayer. */ }
        return null;
      }
      try {
        await refresh();
      } catch (error) {
        showToast(error instanceof Error ? `Action réussie, affichage à actualiser : ${error.message}` : 'Action réussie, affichage à actualiser.', 'warning');
      }
      return result;
    } finally {
      // Libère aussi le verrou si send(), feedback() ou showToast() lève une erreur.
      pending = false;
    }
  };
}
