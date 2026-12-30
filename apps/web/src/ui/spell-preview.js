export function spellEffectText(payload = {}) {
  const bonus = Number(payload.powerBonusPercent?.toFixed(2));
  const effect = baseSpellEffectText(payload);
  return bonus ? effect + ' Puissance ' + (bonus > 0 ? '+' : '') + bonus + ' %.' : effect;
}

function baseSpellEffectText(payload) {
  const magnitude = typeof payload.magnitude === 'number' ? Number(payload.magnitude.toFixed(2)) : 0;
  const duration = typeof payload.durationTicks === 'number' ? payload.durationTicks : 0;
  const turns = duration > 1 ? 'tours' : 'tour';
  switch (payload.effect) {
    case 'damage': return `Inflige ${magnitude} PV de base à la cible, avant résistances.`;
    case 'heal': return `Restaure jusqu’à ${magnitude} PV à un allié.`;
    case 'lust': return `Inflige ${magnitude} points de Luxure à la cible${payload.manaSteal ? ` et vole jusqu’à ${payload.manaSteal} PM` : ''}.`;
    case 'control': return `${payload.soulEffect === 'slow' ? 'Ralentit' : 'Entrave'} la cible pendant ${duration} ${turns}.`;
    case 'buff': return `Renforce un allié pendant ${duration} ${turns}.`;
    case 'debuff': return `Affaiblit la cible pendant ${duration} ${turns}.`;
    default: return payload.effect ?? '';
  }
}
