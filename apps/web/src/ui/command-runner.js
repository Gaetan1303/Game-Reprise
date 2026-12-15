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
      const result = await command.send();
      if (feedback) {
        const message = feedback(result);
        if (message) showToast(message);
      }
      await refresh();
      return result;
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'L’action a échoué.', 'error');
      try { await refresh(); } catch { /* la vue courante reste disponible pour réessayer. */ }
      return null;
    } finally {
      pending = false;
    }
  };
}
