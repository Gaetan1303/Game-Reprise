/**
 * Retour visuel d'une infiltration : le serveur renvoie la scène (`lines`) et l'issue
 * (`blown`) ; jusqu'ici aucun texte n'était affiché pour les actions de PNJ.
 * Pure, pour être testée sans DOM. Durée proportionnelle à la longueur (survol = pause).
 */
export function infiltrationToast(result) {
  const lines = Array.isArray(result?.lines)
    ? result.lines.filter((line) => typeof line === 'string' && line.length > 0)
    : (typeof result?.line === 'string' && result.line.length > 0 ? [result.line] : []);
  if (lines.length === 0) return null;
  const message = lines.join(' ');
  return {
    message,
    kind: result.blown === true ? 'warning' : 'info',
    duration: Math.min(12000, 4000 + message.length * 25),
  };
}
