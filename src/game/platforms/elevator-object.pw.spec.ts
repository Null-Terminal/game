import { expect, test, type JSHandle, type Page } from "@playwright/test";

import type * as AudioModule from "#engine/audio";

import type * as fixture from "#game/platforms/elevator-object/tests/fixture";

test("player rides on the elevator roof along both axes", async ({ page }, testInfo) => {
  const scene = await createScene(page, { rider: "roof" });

  await expect.poll(() => getContactDistance(scene, "roof")).toBeLessThan(2);

  const roof = await page.locator("#game").screenshot({ path: testInfo.outputPath("roof.png") });
  await testInfo.attach("Player on elevator roof", { body: roof, contentType: "image/png" });

  const initial = await getSnapshot(scene);
  expect(initial.elevator.showingFloor).toBe(true);
  await goToStop(scene, 1);

  await expect.poll(async () => (await getSnapshot(scene)).elevator.x).toBeGreaterThan(initial.elevator.x + 95);
  await expect.poll(() => getContactDistance(scene, "roof")).toBeLessThan(2);
  expect((await getSnapshot(scene)).player.x).toBeGreaterThan(initial.player.x + 90);

  await goToStop(scene, 2);

  await expect.poll(async () => (await getSnapshot(scene)).elevator.y).toBeGreaterThan(initial.elevator.y + 95);
  await expect.poll(() => getContactDistance(scene, "roof")).toBeLessThan(2);
  expect((await getSnapshot(scene)).elevator.targetStop).toBe(2);

  await goToStop(scene, 0);

  await expect.poll(async () => (await getSnapshot(scene)).elevator.x).toBeLessThan(initial.elevator.x + 2);
  await expect.poll(async () => (await getSnapshot(scene)).elevator.y).toBeLessThan(initial.elevator.y + 2);
  await expect.poll(() => getContactDistance(scene, "roof")).toBeLessThan(2);
});

test("panel lights during travel and goes dark at each stop", async ({ page }) => {
  const scene = await createScene(page, { rider: "floor" });

  await expect.poll(() => getContactDistance(scene, "floor")).toBeLessThan(2);

  const initial = await getSnapshot(scene);

  await page.keyboard.down("e");
  await expect.poll(async () => (await getSnapshot(scene)).elevator.targetStop).toBe(1);
  await page.keyboard.up("e");

  await expect.poll(async () => (await getSnapshot(scene)).panel.active).toBe(true);
  await expect.poll(async () => (await getSnapshot(scene)).elevator.x).toBeGreaterThan(initial.elevator.x + 99);
  await expect.poll(() => getContactDistance(scene, "floor")).toBeLessThan(2);
  expect((await getSnapshot(scene)).player.x).toBeGreaterThan(initial.player.x + 90);
  await expect.poll(async () => (await getSnapshot(scene)).panel.active).toBe(false);

  await page.keyboard.down("e");
  await expect.poll(async () => (await getSnapshot(scene)).elevator.targetStop).toBe(2);
  await page.keyboard.up("e");

  await expect.poll(async () => (await getSnapshot(scene)).panel.active).toBe(true);
  await expect.poll(async () => (await getSnapshot(scene)).elevator.y).toBeGreaterThan(initial.elevator.y + 99);
  await expect.poll(() => getContactDistance(scene, "floor")).toBeLessThan(2);
  await expect.poll(async () => (await getSnapshot(scene)).panel.active).toBe(false);

  await page.keyboard.down("e");
  await expect.poll(async () => (await getSnapshot(scene)).elevator.targetStop).toBe(0);
  await page.keyboard.up("e");

  await expect.poll(async () => (await getSnapshot(scene)).panel.active).toBe(true);
  await expect.poll(async () => (await getSnapshot(scene)).elevator.y).toBeLessThan(initial.elevator.y + 1);
  await expect.poll(async () => (await getSnapshot(scene)).panel.active).toBe(false);
});

test("the elevator motor plays only during travel", async ({ page }) => {
  const scene = await createScene(page, { rider: "floor" });

  const counts = await scene.evaluate(async ({ elevator }) => {
    const audioUrl = "/src/engine/audio.ts";
    const { getAudioContext } = await import(audioUrl) as typeof AudioModule;
    const context = getAudioContext();
    const createBufferSource = context.createBufferSource.bind(context);
    const motor = elevator.options.show.sounds["moving"];
    let starts = 0;
    let stops = 0;

    context.createBufferSource = () => {
      const source = createBufferSource();
      const start = source.start.bind(source);
      const stop = source.stop.bind(source);

      source.start = () => {
        if (source.buffer === motor?.buffer) {
          starts++;
        }

        start();
      };

      source.stop = () => {
        if (source.buffer === motor?.buffer) {
          stops++;
        }

        stop();
      };

      return source;
    };

    try {
      elevator.goToStop(1);

      await new Promise<void>((resolve) => {
        const check = () => {
          if (elevator.x >= 450 && !elevator.isMoving) {
            resolve();

          } else {
            requestAnimationFrame(check);
          }
        };

        requestAnimationFrame(check);
      });

      return { starts, stops };

    } finally {
      context.createBufferSource = createBufferSource;
    }
  });

  expect(counts).toEqual({ starts: 1, stops: 1 });
});

test("calling a stop replaces the initial movement", async ({ page }) => {
  const scene = await createScene(page, {
    rider: "roof",
    movement: { path: [[500, 100]], speed: 200 }
  });

  const initial = await getSnapshot(scene);
  await expect.poll(async () => (await getSnapshot(scene)).elevator.x).toBeGreaterThan(390);

  const moving = await getSnapshot(scene);
  expect(moving.panel.x - moving.elevator.x).toBeCloseTo(initial.panel.x - initial.elevator.x, 0);
  expect(moving.panel.y - moving.elevator.y).toBeCloseTo(initial.panel.y - initial.elevator.y, 0);

  await goToStop(scene, 0);

  await expect.poll(async () => (await getSnapshot(scene)).elevator.x).toBeLessThan(352);
  await expect.poll(() => getContactDistance(scene, "roof")).toBeLessThan(2);

  const returned = await getSnapshot(scene);
  expect(returned.panel.x - returned.elevator.x).toBeCloseTo(initial.panel.x - initial.elevator.x, 0);
  expect(returned.panel.y - returned.elevator.y).toBeCloseTo(initial.panel.y - initial.elevator.y, 0);
});

test("the saved state remembers which stop the elevator was heading to", async ({ page }) => {
  const scene = await createScene(page, { rider: "floor" });

  const result = await scene.evaluate(({ elevator }) => {
    elevator.goToStop(1);
    const saved = elevator.state.save();

    elevator.goToStop(2);
    elevator.state.restore(saved);

    const restoredStop = elevator.targetStop;
    elevator.nextStop();

    return { restoredStop, nextStop: elevator.targetStop };
  });

  expect(result).toEqual({ restoredStop: 1, nextStop: 2 });
});

test("a pooled elevator registers its state only once", async ({ page }) => {
  const scene = await createScene(page, { rider: "floor" });

  const result = await scene.evaluate(({ world, ElevatorObject, elevator }) => {
    const { options } = elevator;
    elevator.destroy();

    const pointer = world.createPersistentObject(ElevatorObject, options);
    const reused = world.objects.get(...pointer);

    if (reused == null) {
      throw new Error("Elevator was not recreated");
    }

    return { sameObject: reused === elevator, state: reused.state.save()["targetStop"] };
  });

  expect(result).toEqual({ sameObject: true, state: 0 });
});

test("reloading the level removes the previous elevator drawing", async ({ page }) => {
  const scene = await createScene(page, { rider: "floor" });

  const result = await scene.evaluate(async ({ world, World, ElevatorObject, elevator }) => {
    const { game } = world;
    const { canvas } = game;
    const { options, render } = elevator;
    const drawBitmap = render.drawBitmap.bind(render);
    let staleDraws = 0;

    render.drawBitmap = (frame) => {
      if (elevator.destroyed) {
        staleDraws++;
      }

      drawBitmap(frame);
    };

    try {
      const currentWorld = await game.loadLevel(async () => new World({
        persistentObjects: World.of([[ElevatorObject, options]])
      }));

      canvas.stop();

      const current = currentWorld.objects.get(ElevatorObject.kind, 0)!;
      current.move(0, 100);

      const ctx = canvas.context;
      canvas.events.scene.emit({ ctx, delta: 1 / 60, now: performance.now() });

      return { destroyed: elevator.destroyed, currentY: current.y, previousY: elevator.y, staleDraws };
    } finally {
      game.destroy();
    }
  });

  expect(result).toEqual({ destroyed: true, currentY: 200, previousY: 100, staleDraws: 0 });
});

test("an elevator resumes its selected stop after its arena is restored", async ({ page }) => {
  const scene = await createScene(page, { rider: "floor" });

  const result = await scene.evaluate(async ({ World, world, ElevatorObject, elevator }) => {
    const source = () => ({
      objects: World.of([[ElevatorObject, { ...elevator.options, x: 650, y: 100 }]])
    });

    const arena = await world.arenas.loadArena(source);
    world.game.canvas.stop();

    const moving = world.objects.get(ElevatorObject.kind, 1);

    if (!(moving instanceof ElevatorObject)) {
      throw new Error("Arena elevator was not created");
    }

    moving.goToStop(2);
    await world.arenas.unloadArena(arena);
    await world.arenas.restoreArena(arena);

    const restored = world.objects.get(ElevatorObject.kind, 1);

    if (!(restored instanceof ElevatorObject)) {
      throw new Error("Arena elevator was not restored");
    }

    return { targetStop: restored.targetStop, position: [restored.x, restored.y] };
  });

  expect(result.targetStop).toBe(2);
  expect(result.position).toEqual([650, 100]);
});

test("cabin ceiling blocks the player's jetpack from below", async ({ page }) => {
  const scene = await createScene(page, { rider: "floor" });
  await expect.poll(() => getContactDistance(scene, "floor")).toBeLessThan(2);

  await page.keyboard.down("ArrowUp");
  const contact = await observeCeilingContact(scene);
  await page.keyboard.up("ArrowUp");

  expect(contact.rise).toBeGreaterThan(30);
  expect(contact.penetration).toBeLessThan(2);
});

const fixtureUrl = "/src/game/platforms/elevator-object/tests/fixture.ts";

async function createScene(page: Page, options: fixture.ElevatorSceneOptions): Promise<JSHandle<fixture.ElevatorScene>> {
  await page.goto("/tests/fixture.html");

  return page.evaluateHandle(async ({ url, options }) => {
    const { createElevatorScene } = await import(url) as typeof fixture;
    return createElevatorScene(options);
  }, { url: fixtureUrl, options });
}

async function getSnapshot(scene: JSHandle<fixture.ElevatorScene>) {
  return scene.evaluate(({ elevator, panel, player }) => {
    return {
      elevator: {
        x: elevator.x,
        y: elevator.y,
        targetStop: elevator.targetStop,
        showingFloor: elevator.animation.nowPlaying === elevator.options.show,
        floorTop: elevator.y + elevator.height,
        roofTop: elevator.render.ceilingBounds?.[3] ?? null
      },

      panel: {
        x: panel.x,
        y: panel.y,
        active: panel.animation.nowPlaying === panel.options.showActive
      },

      player: { x: player.x, y: player.y }
    };
  });
}

async function goToStop(scene: JSHandle<fixture.ElevatorScene>, index: number) {
  await scene.evaluate(({ elevator }, index) => {
    elevator.goToStop(index);
  }, index);
}

async function getContactDistance(scene: JSHandle<fixture.ElevatorScene>, surface: "floor" | "roof") {
  const state = await getSnapshot(scene);
  const top = surface === "floor" ? state.elevator.floorTop : state.elevator.roofTop;
  return top == null ? Infinity : Math.abs(state.player.y - top);
}

async function observeCeilingContact(scene: JSHandle<fixture.ElevatorScene>) {
  return scene.evaluate(({ elevator, player }) => new Promise<{ rise: number; penetration: number }>((resolve) => {
    const startY = player.y;
    let highestY = startY;
    let deepestPenetration = -Infinity;
    let frames = 0;

    const sample = () => {
      highestY = Math.max(highestY, player.y);

      const ceilingBottom = elevator.render.ceilingBounds?.[1] ?? Infinity;
      deepestPenetration = Math.max(deepestPenetration, player.y + player.height - ceilingBottom);

      if (++frames < 60) {
        requestAnimationFrame(sample);
      } else {
        resolve({ rise: highestY - startY, penetration: deepestPenetration });
      }
    };

    requestAnimationFrame(sample);
  }));
}
