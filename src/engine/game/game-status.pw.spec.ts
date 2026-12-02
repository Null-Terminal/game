import { expect, test, type JSHandle, type Page } from "@playwright/test";

import type * as fixture from "#engine/game/tests/fixture";

test("game can start paused and stays paused after loading a level", async ({ page }) => {
  const scene = await createScene(page, true);

  const result = await scene.evaluate(async ({ game, canvas, createWorld, destroy }) => {
    const initiallyPaused = game.status.paused && canvas.paused;
    await game.loadLevel(async () => createWorld());
    const pausedAfterLoad = game.status.paused && canvas.paused;

    game.status.resume();
    const resumed = game.status.playing && !canvas.paused;

    destroy();
    return { initiallyPaused, pausedAfterLoad, resumed };
  });

  expect(result).toEqual({ initiallyPaused: true, pausedAfterLoad: true, resumed: true });
});

test("level loading pauses the canvas and reports its lifecycle", async ({ page }) => {
  const scene = await createScene(page);

  const result = await scene.evaluate(async ({ game, canvas, createWorld, destroy }) => {
    const events: string[] = [];
    const activeStates: boolean[] = [];
    game.status.events.change.on(() => activeStates.push(game.status.active));
    const off = game.onLevelLoad(
      () => events.push("loading"),
      () => events.push("loaded")
    );

    let completeLoad!: (world: ReturnType<typeof createWorld>) => void;
    const pendingWorld = new Promise<ReturnType<typeof createWorld>>((resolve) => {
      completeLoad = resolve;
    });

    const loading = game.loadLevel(() => pendingWorld);
    const duringLoad = {
      loading: game.status.loadingLevel,
      hasWorld: game.hasWorld,
      paused: canvas.paused,
      activeStates: [...activeStates],
      events: [...events]
    };

    completeLoad(createWorld());
    const world = await loading;

    const afterLoad = {
      activeWorld: game.world === world,
      hasWorld: game.hasWorld,
      loading: game.status.loadingLevel,
      paused: canvas.paused,
      activeStates,
      events: [...events]
    };

    off();
    destroy();

    return { duringLoad, afterLoad };
  });

  expect(result.duringLoad).toEqual({
    loading: true,
    hasWorld: false,
    paused: true,
    activeStates: [false],
    events: ["loading"]
  });

  expect(result.afterLoad).toEqual({
    activeWorld: true,
    hasWorld: true,
    loading: false,
    paused: false,
    activeStates: [false, true],
    events: ["loading", "loaded"]
  });
});

test("a failed load preserves the current world and reports the error", async ({ page }) => {
  const scene = await createScene(page);

  const result = await scene.evaluate(async ({ game, canvas, createWorld, destroy }) => {
    const original = await game.loadLevel(async () => createWorld());
    const events: string[] = [];

    game.onLevelLoad(
      () => events.push("loading"),
      () => events.push("loaded"),
      (err) => events.push(err instanceof Error ? err.message : String(err))
    );

    let message = "";

    try {
      await game.loadLevel(async () => {
        throw new Error("broken level");
      });

    } catch (error) {
      message = error instanceof Error ? error.message : String(error);
    }

    const result = {
      message,
      events,
      originalActive: game.world === original && !original.destroyed,
      loading: game.status.loadingLevel,
      paused: canvas.paused
    };

    destroy();

    return result;
  });

  expect(result).toEqual({
    message: "broken level",
    events: ["loading", "broken level"],
    originalActive: true,
    loading: false,
    paused: false
  });
});

test("restart loads a fresh world without reloading the page", async ({ page }) => {
  const scene = await createScene(page);

  const result = await scene.evaluate(async ({ game, canvas, createWorld, destroy }) => {
    let loadCount = 0;

    const first = await game.loadLevel(async () => {
      loadCount++;
      return createWorld();
    });

    game.camera.x = 100;
    game.status.pause();
    game.status.resume();
    game.status.pause();

    const restartStates: boolean[][] = [];
    game.status.events.change.on(() => {
      const { active, restarting, loadingLevel } = game.status;
      restartStates.push([active, restarting, loadingLevel]);
    });

    await game.status.restart();

    const result = {
      loadCount,
      firstDestroyed: first.destroyed,
      newWorld: game.world !== first,
      cameraX: game.camera.x,
      playing: game.status.playing,
      paused: canvas.paused,
      restartStates
    };

    destroy();

    return result;
  });

  expect(result).toEqual({
    loadCount: 2,
    firstDestroyed: true,
    newWorld: true,
    cameraX: 0,
    playing: true,
    paused: false,
    restartStates: [[false, true, false], [false, true, true], [false, true, false], [true, false, false]]
  });
});

const fixtureUrl = "/src/engine/game/tests/fixture.ts";

async function createScene(page: Page, startPaused = false): Promise<JSHandle<fixture.LevelScene>> {
  await page.goto("/tests/fixture.html");

  return page.evaluateHandle(async ({ url, startPaused }) => {
    const { createLevelScene } = await import(url) as typeof fixture;
    return createLevelScene(startPaused);
  }, { url: fixtureUrl, startPaused });
}
