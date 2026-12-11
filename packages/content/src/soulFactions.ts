export const essenceFactions: Readonly<Record<string, string>> = {
  Vampirique: 'Voss', Givre: 'Caëlith', Or: 'Aurenthas', Lave: 'Khorrath', Spectrale: 'Teuthas',
  Umbrale: 'Tisseurs', Miroir: 'Tisseurs', Synthétique: 'Ouroboros', Solaire: 'ASU',
};
export const soulFactions = [...new Set([...Object.values(essenceFactions),'Conclave','Transfuges'])];
