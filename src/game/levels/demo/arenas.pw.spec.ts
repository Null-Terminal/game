import { expect, test } from "@playwright/test";

import type * as GameModule from "#engine/game";

import type * as ArenasModule from "#game/levels/demo/arenas";
import type * as PersonModule from "#game/characters/person-object";

test("the demo loads its street and permanent background arenas", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));

  await page.goto("/game.html");
  await expect(page.locator("#loading")).toBeHidden({ timeout: 30_000 });

  expect(errors).toEqual([]);
});

test("scaffold transition loads the upper arena after the street unloads", async ({ page }) => {
  await page.goto("/tests/fixture.html");

  const result = await page.evaluate(async ({ gameUrl, arenasUrl, personUrl }) => {
    const [{ Camera, Game, RenderCanvas, World }, { createDemoArenas }, { PersonObject }] = await Promise.all([
      import(gameUrl) as Promise<typeof GameModule>,
      import(arenasUrl) as Promise<typeof ArenasModule>,
      import(personUrl) as Promise<typeof PersonModule>
    ]);

    const canvas = new RenderCanvas(document.getElementById("game") as HTMLCanvasElement, {
      width: 900, height: 650, backend: "2d"
    });

    const game = Game.camera(new Camera()).create(canvas);

    try {
      const declaration = createDemoArenas();
      const world = await game.loadLevel(async () => new World({
        persistentObjects: [[PersonObject, { x: 3000, y: 2500 }]],
        arenas: declaration
      }));

      canvas.stop();

      const player = world.objects.get(PersonObject.kind, 0)!;
      const street = world.arenas.getByRef(declaration.refs.street)!;
      const transitions = world.arenas.getByRef(declaration.refs.transitions)!;

      await world.arenas.unloadArena(street);
      game.settings.set("sleep", { distanceScreens: 1 });
      game.sleep.sync();

      const boundary = world.findInteractCollisions(
        player.x, player.y, player.x + player.width, player.y + player.height
      ).find(({ object }) => object.arena === transitions)?.object;

      boundary?.visit(player);
      await new Promise<void>((resolve) => setTimeout(resolve, 0));

      return {
        streetLoaded: street.loaded,
        transitionsLoaded: transitions.loaded,
        boundaryFound: boundary != null,
        boundarySleeping: boundary?.status.sleeping,
        upperLoaded: world.arenas.getByRef(declaration.refs.upper)?.loaded === true
      };

    } finally {
      game.destroy();
    }
  }, {
    gameUrl: "/src/engine/game.ts",
    arenasUrl: "/src/game/levels/demo/arenas.ts",
    personUrl: "/src/game/characters/person-object.ts"
  });

  expect(result).toEqual({
    streetLoaded: false,
    transitionsLoaded: true,
    boundaryFound: true,
    boundarySleeping: false,
    upperLoaded: true
  });
});
