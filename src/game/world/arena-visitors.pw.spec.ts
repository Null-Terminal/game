import { expect, test } from "@playwright/test";

import type { ArenaDefinition } from "#engine/game";

import { createInteractionScene } from "#game/tests/browser";

test("a transition loads on either side without duplicate requests", async ({ page }) => {
  const scene = await createInteractionScene(page);

  const result = await scene.evaluate(async ({ game, World, Arenas, PersonObject, InteractObject, preloadArenaOnContact, destroy }) => {
    let loads = 0;

    const arenas = Arenas.declare({
      start: (): ArenaDefinition => ({
        objects: World.of([[InteractObject, {
          bbox: [0, 0, 200, 200],
          sleep: false,
          visitors: [preloadArenaOnContact(arenas.refs.target)]
        }]])
      }),
      target: () => {
        loads++;
        return { objects: [] };
      }
    });

    arenas.preload(arenas.refs.start);
    const world = await game.loadLevel(async () => new World({
      persistentObjects: [[PersonObject, { x: 50, y: 400 }]],
      arenas
    }));

    game.canvas.stop();

    const player = world.objects.get(PersonObject.kind, 0)!;
    const boundary = world.objects.get(InteractObject.kind, 0)!;

    const before = loads;

    player.y = 120;
    const collisionVisible = world.findInteractCollisions(
      player.x, player.y, player.x + player.width, player.y + player.height
    ).some(({ object }) => object === boundary);

    boundary.visit(player);
    boundary.visit(player);

    await new Promise<void>((resolve) => setTimeout(resolve, 0));

    const afterCrossing = { loads, arenas: world.arenas.size };

    boundary.visit(player);
    const afterRepeatedVisit = loads;

    const target = world.arenas.getByRef(arenas.refs.target)!;
    await world.arenas.unloadArena(target);
    player.y = 0;
    boundary.visit(player);
    player.y = 120;
    boundary.visit(player);

    await new Promise<void>((resolve) => setTimeout(resolve, 0));

    const afterReturn = { loads, restored: target.loaded };
    destroy();

    return { before, collisionVisible, afterCrossing, afterRepeatedVisit, afterReturn };
  });

  expect(result).toEqual({
    before: 0,
    collisionVisible: true,
    afterCrossing: { loads: 1, arenas: 2 },
    afterRepeatedVisit: 1,
    afterReturn: { loads: 1, restored: true }
  });
});

test("a horizontal transition responds from either side", async ({ page }) => {
  const scene = await createInteractionScene(page);

  const result = await scene.evaluate(async ({ game, World, Arenas, PersonObject, InteractObject, preloadArenaOnContact, destroy }) => {
    let loads = 0;

    const arenas = Arenas.declare({
      start: (): ArenaDefinition => ({
        objects: World.of([[InteractObject, {
          bbox: [0, 0, 200, 200],
          sleep: false,
          visitors: [preloadArenaOnContact(arenas.refs.target)]
        }]])
      }),
      target: () => {
        loads++;
        return { objects: [] };
      }
    });

    arenas.preload(arenas.refs.start);
    const world = await game.loadLevel(async () => new World({
      persistentObjects: [[PersonObject, { x: 300, y: 50 }]],
      arenas
    }));

    game.canvas.stop();

    const player = world.objects.get(PersonObject.kind, 0)!;
    const boundary = world.objects.get(InteractObject.kind, 0)!;

    const before = loads;
    player.x = 150;
    boundary.visit(player);

    await new Promise<void>((resolve) => setTimeout(resolve, 0));
    const fromRight = loads;

    const target = world.arenas.getByRef(arenas.refs.target)!;
    await world.arenas.unloadArena(target);
    player.x = 20;
    boundary.visit(player);
    await new Promise<void>((resolve) => setTimeout(resolve, 0));

    const fromLeft = { loads, restored: target.loaded };
    destroy();

    return { before, fromRight, fromLeft };
  });

  expect(result).toEqual({ before: 0, fromRight: 1, fromLeft: { loads: 1, restored: true } });
});
