import { expect, test, startCampaign } from './fixtures.mjs';

const api = 'http://127.0.0.1:3001';

// Parcours e2e P0-1 : une raider mise à terre par les défenseurs est capturée
// par sa santé (cause `health`), résolue en `resurrect`, puis l'alliée
// ressuscitée rejoint la vague suivante et accepte un commandement. Avant le
// correctif, le commandement tombait sur la raider (id dupliqué) et échouait.
// Piloté par l'API via la fixture `request` de Playwright (serveur réel,
// build de production) : ne dépend pas du navigateur.
test('Capture par santé, résurrection et commandement de l’alliée', async ({ request }) => {
  test.setTimeout(120_000);
  const post = async (path, data = {}) => {
    const response = await request.post(`${api}${path}`, { data });
    expect(response.ok(), await response.text()).toBe(true);
    return response.json();
  };
  const action = (id, data = {}) => post(`/dungeons/demo/actions/${id}`, data);

  await startCampaign(action);

  // Réputation au plafond : seule la sauvegarde HTTP permet de la poser, et
  // les monstres sont boostés pour mettre la raider à terre dès la vague 1
  // (exportSave refuse pendant un raid : la manipulation précède le end-day).
  const saved = await (await request.get(`${api}/dungeons/demo/save`)).json();
  const fixture = JSON.parse(saved.save);
  fixture.dungeon.reputation = 100;
  for (const [, room] of fixture.dungeon.rooms.value) {
    for (const occupant of room.occupants ?? []) {
      if (occupant.kind === 'monster') {
        occupant.attack = 150;
        occupant.hp = 500;
        occupant.maxHp = 500;
      }
    }
  }
  await post('/dungeons/demo/save', { save: JSON.stringify(fixture) });

  await action('end-day');

  let resolvedCaptures = 0;
  for (let step = 0; step < 400; step += 1) {
    const dto = await (await request.get(`${api}/dungeons/demo`)).json();
    const raid = dto.raid;
    expect(raid, 'le raid doit être actif après le rituel').not.toBeNull();

    if (dto.capturePending !== null) {
      const choices = dto.actions
        .filter((entry) => entry.id === 'resolve-capture')
        .map((entry) => entry.payload.choice);
      if (resolvedCaptures === 0) {
        expect(raid.captureCause, 'la raider doit être capturée par sa santé').toBe('health');
        expect(choices).toContain('resurrect');
        await action('resolve-capture', { choice: 'resurrect' });
      } else {
        await action('resolve-capture', { choice: 'kiss' });
      }
      resolvedCaptures += 1;
      continue;
    }

    if (raid.complete) break;

    if (raid.blockedReason !== null) {
      await action('continue-raid');
      continue;
    }

    if (raid.battle !== null || raid.trapEncounter !== null) {
      if (raid.trapEncounter !== null && raid.trapPhase === 'selection') {
        const trap = raid.trapArsenal?.find(item => item.enabled);
        expect(trap).toBeDefined();
        await action('trigger-trap', { trapId: trap.id });
        continue;
      }
      if (raid.trapEncounter !== null && raid.trapPhase === 'trap') {
        await action('continue-trap');
        continue;
      }
      if (resolvedCaptures > 0) {
        const battleResponse = await request.get(`${api}/dungeons/demo/battle`);
        const battle = battleResponse.ok() ? await battleResponse.json() : null;
        if (battle !== null && Array.isArray(battle.actors)) {
          const ally = battle.actors.find((actor) => actor.kind === 'ally');
          if (ally !== undefined) {
            const raider = battle.actors.find((actor) => actor.kind === 'raider');
            expect(raider, 'la vague suivante garde sa raider').toBeDefined();
            expect(ally.id.startsWith('ally-'), `id d'alliée préfixé : ${ally.id}`).toBe(true);
            expect(ally.id).not.toBe(raider.id);
            expect(ally.side).toBe('dungeon');
            expect(battle.actors.filter((actor) => actor.id === raider.id)).toHaveLength(1);

            const commanded = await request.post(`${api}/dungeons/demo/actions/battle-command`, {
              data: { actorId: ally.id, targetId: raider.id },
            });
            expect(commanded.ok(), await commanded.text()).toBe(true);
            return;
          }
        }
      }
      await action('end-battle-turn');
      continue;
    }

    await action('advance-raid');
  }

  throw new Error(`L’alliée ressuscitée n’a jamais été commandée (${resolvedCaptures} captures résolues).`);
});
