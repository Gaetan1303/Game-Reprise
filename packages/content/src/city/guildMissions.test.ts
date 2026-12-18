import { describe, expect, it } from 'vitest';
import {
  CITY,
  DISTRICTS,
  FERRY,
  GUILD_CONTRACT_COUNTS,
  GUILD_CONTRACTS,
  HISTORICAL_GUILD_CONTRACTS,
  STONE,
  WORLD_PLACES,
} from '../worldMap.js';
import { npcDefinitionById } from '../npcs.js';
import {
  EXTRA_GUILD_CONTRACTS,
  GUILD_MISSION_TEXTS,
  GUILD_RANKS,
  PLANNED_GUILD_CONTRACTS,
  guildRankTitle,
  nextGuildRank,
} from './guildMissions.js';
import { buildTurnIn } from './receptionistTurnIn.js';

describe('contrats de guilde — données', () => {
  it('les contrats supplémentaires sont fusionnés après ceux d’origine', () => {
    expect(GUILD_CONTRACTS.slice(GUILD_CONTRACT_COUNTS.historical)).toEqual(EXTRA_GUILD_CONTRACTS);
    expect(GUILD_CONTRACT_COUNTS).toEqual({
      historical: HISTORICAL_GUILD_CONTRACTS.length,
      additional: EXTRA_GUILD_CONTRACTS.length,
      playable: GUILD_CONTRACTS.filter((contract) =>
        !['Extermination', 'Purge', 'Chasse', 'Traque'].includes(contract.category)).length,
      locked: GUILD_CONTRACTS.filter((contract) =>
        ['Extermination', 'Purge', 'Chasse', 'Traque'].includes(contract.category)).length,
      planned: PLANNED_GUILD_CONTRACTS.length,
    });
  });

  it('les ids de lieux dupliqués (sans import circulaire) restent synchronisés avec worldMap', () => {
    const place = (id: string) => EXTRA_GUILD_CONTRACTS.find((contract) => contract.id === id)!.place;
    expect(place('cave-de-la-taverne')).toBe(CITY);
    expect(place('gobelins-du-bac')).toBe(FERRY);
    expect(place('sentinelle-fissuree')).toBe(STONE);
  });

  it('les ids sont uniques, tous contrats confondus', () => {
    const ids = [...GUILD_CONTRACTS, ...PLANNED_GUILD_CONTRACTS].map((contract) => contract.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('chaque contrat actif vise un lieu existant et déverrouillable', () => {
    for (const contract of GUILD_CONTRACTS) {
      const place = WORLD_PLACES.find((entry) => entry.id === contract.place);
      expect(place, contract.id).toBeDefined();
      expect(place!.locked, contract.id).toBeUndefined();
      expect(contract.gold > 0n && contract.minutes > 0, contract.id).toBe(true);
    }
  });

  it('les contrats planifiés visent des lieux encore verrouillés', () => {
    for (const contract of PLANNED_GUILD_CONTRACTS) {
      const place = WORLD_PLACES.find((entry) => entry.id === contract.place);
      expect(place?.locked, contract.id).toBeTruthy();
    }
  });

  it('les contrats de ville imposent un quartier valide, les autres non', () => {
    const districts = new Set<string>(DISTRICTS.map((district) => district.id));
    for (const contract of GUILD_CONTRACTS) {
      if (contract.place === CITY && GUILD_CONTRACT_COUNTS.historical <= GUILD_CONTRACTS.indexOf(contract)) {
        expect(districts.has(contract.district ?? ''), contract.id).toBe(true);
      } else if (contract.place !== CITY) {
        expect(contract.district, contract.id).toBeUndefined();
      }
    }
  });

  it('chaque palier de renommée exigé correspond à un rang et les gains montent avec le rang', () => {
    const thresholds = new Set(GUILD_RANKS.map((rank) => rank.minRenown));
    for (const contract of [...EXTRA_GUILD_CONTRACTS, ...PLANNED_GUILD_CONTRACTS]) {
      expect(thresholds.has(contract.renown), contract.id).toBe(true);
    }
    const bestOf = (renown: number) => EXTRA_GUILD_CONTRACTS.filter((contract) => contract.renown === renown)
      .reduce((max, contract) => (contract.gold > max ? contract.gold : max), 0n);
    expect(bestOf(1) > bestOf(0)).toBe(true);
    expect(bestOf(3) > bestOf(1)).toBe(true);
    expect(bestOf(6) > bestOf(3)).toBe(true);
    expect(bestOf(10) > bestOf(6)).toBe(true);
  });
});

describe('rangs de guilde', () => {
  it('commencent à Aspirant et montent avec la renommée', () => {
    expect(guildRankTitle(0)).toBe('Aspirant');
    expect(guildRankTitle(1)).toBe('Éclaireur');
    expect(guildRankTitle(2)).toBe('Éclaireur');
    expect(guildRankTitle(3)).toBe('Pisteur');
    expect(guildRankTitle(6)).toBe('Vétéran');
    expect(guildRankTitle(10)).toBe('Maître des Marches');
    expect(guildRankTitle(99)).toBe('Maître des Marches');
  });

  it('donnent le prochain palier, puis null au sommet', () => {
    expect(nextGuildRank(0)).toEqual({ minRenown: 1, title: 'Éclaireur' });
    expect(nextGuildRank(4)).toEqual({ minRenown: 6, title: 'Vétéran' });
    expect(nextGuildRank(10)).toBeNull();
  });

  it('sont triés par renommée croissante', () => {
    const values = GUILD_RANKS.map((rank) => rank.minRenown);
    expect(values).toEqual([...values].sort((a, b) => a - b));
  });
});

describe('textes de mission et remise à la Réceptionniste', () => {
  it('chaque contrat supplémentaire a un briefing, une narration, une remise et un conseil', () => {
    for (const contract of EXTRA_GUILD_CONTRACTS) {
      const text = GUILD_MISSION_TEXTS[contract.id];
      expect(text, contract.id).toBeDefined();
      expect(npcDefinitionById(text!.giverId), `${contract.id} → ${text!.giverId}`).toBeDefined();
      expect(text!.briefing.length, contract.id).toBeGreaterThan(0);
      expect(text!.onClaim.length, contract.id).toBeGreaterThan(0);
      expect(text!.onSurvey.length, contract.id).toBeGreaterThan(10);
      expect(text!.tip.length, contract.id).toBeGreaterThan(5);
    }
  });

  it('aucun texte ne correspond à un contrat inconnu', () => {
    const ids = new Set(GUILD_CONTRACTS.map((contract) => contract.id));
    for (const id of Object.keys(GUILD_MISSION_TEXTS)) expect(ids.has(id), id).toBe(true);
  });

  it('chaque contrat actif a une scène de remise complète, variables résolues', () => {
    for (const contract of GUILD_CONTRACTS) {
      const scene = buildTurnIn(contract.id, {
        handedIn: 0, renownBefore: 0, renownAfter: 1, nearClosing: false,
        gold: contract.gold, evidence: contract.evidence ?? 'preuve',
      }, 0.3);
      expect(scene.lines.length, contract.id).toBeGreaterThanOrEqual(5);
      expect(scene.choices.length, contract.id).toBeGreaterThanOrEqual(4);
      for (const line of [...scene.lines, ...scene.choices.flatMap((choice) => choice.lines)]) {
        expect(line.text, contract.id).not.toMatch(/\{[a-z]+\}/);
      }
    }
  });

  it('un franchissement de rang ajoute la cérémonie correspondante', () => {
    const base = { handedIn: 2, nearClosing: false, gold: 40n };
    const normal = buildTurnIn('cave-de-la-taverne', { ...base, renownBefore: 0, renownAfter: 0 }, 0);
    const rankUp = buildTurnIn('cave-de-la-taverne', { ...base, renownBefore: 0, renownAfter: 1 }, 0);
    expect(rankUp.lines.length).toBeGreaterThan(normal.lines.length);
    expect(rankUp.lines.some((line) => line.text.includes('Éclaireur'))).toBe(true);
  });

  it('l’accueil et la fermeture changent avec la familiarité', () => {
    const ctx = { renownBefore: 0, renownAfter: 0, gold: 30n };
    const formal = buildTurnIn('cave-de-la-taverne', { ...ctx, handedIn: 0, nearClosing: false }, 0).lines[0]!.text;
    const friendly = buildTurnIn('cave-de-la-taverne', { ...ctx, handedIn: 9, nearClosing: false }, 0).lines[0]!.text;
    const closing = buildTurnIn('cave-de-la-taverne', { ...ctx, handedIn: 0, nearClosing: true }, 0).lines[0]!.text;
    expect(new Set([formal, friendly, closing]).size).toBe(3);
  });
});
