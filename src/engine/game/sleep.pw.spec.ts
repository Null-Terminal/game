import { expect, test, type JSHandle, type Page } from "@playwright/test";

import type * as fixture from "#engine/game/tests/sleep-fixture";

type SleepScene = Awaited<ReturnType<typeof fixture.createSleepScene>>;

test("destroy removes an object before the sleep update", async ({ page }) => {
  const scene = await createScene(page);

  const result = await scene.evaluate(({ game, world, probe, destroy }) => {
    const pointer = [...probe.poolPointer] as const;
    probe.destroy();
    game.sleep.sync();

    const result = {
      destroyed: probe.destroyed,
      inPool: world.objects.has(...pointer)
    };

    destroy();

    return result;
  });

  expect(result).toEqual({ destroyed: true, inPool: false });
});

test("a sleeping object still wakes after its pool slot changes", async ({ page }) => {
  const scene = await createScene(page);

  const result = await scene.evaluate(({ game, world, probe, createProbe, destroy }) => {
    try {
      const moved = createProbe(900);
      const initialSlot = moved.poolPointer[1];
      const initiallyAsleep = moved.status.sleeping;

      probe.destroy();
      game.camera.x = 850;
      game.sleep.sync();

      return {
        initialSlot,
        finalSlot: moved.poolPointer[1],
        initiallyAsleep,
        awake: !moved.status.sleeping,
        collides: world.hasCollision(900, 0, 910, 10)
      };
    } finally {
      destroy();
    }
  });

  expect(result).toEqual({ initialSlot: 1, finalSlot: 0, initiallyAsleep: true, awake: true, collides: true });
});

test("nearby objects take batch slots and farther objects wake in distance order on subsequent frames", async ({ page }) => {
  const scene = await createScene(page, { wakeBatchSize: 2 });

  const result = await scene.evaluate(({ game, canvas, probe, createProbe, world, destroy }) => {
    try {
      const farthest = createProbe(490);
      const farther = createProbe(480);
      const middle = createProbe(470);
      const closer = createProbe(460);
      const ctx = canvas.canvas.getContext("2d")!;
      const now = performance.now() + 1000;

      const sample = (offset: number) => {
        const frame = { ctx, now: now + offset, delta: 0.016 };
        canvas.events.beforeRender.emit(frame);
        canvas.events.scene.emit(frame);
        return [probe, closer, middle, farther, farthest].map((go) => !go.status.sleeping);
      };

      game.camera.x = 300;
      const first = sample(0);
      const nearestCollides = world.hasCollision(350, 0, 360, 10);
      const second = sample(16);

      game.camera.x = 340;
      const third = sample(32);
      return { first, second, third, nearestCollides };
    } finally {
      destroy();
    }
  });

  expect(result).toEqual({
    first: [true, true, false, false, false],
    second: [true, true, true, true, false],
    third: [true, true, true, true, true],
    nearestCollides: true
  });
});

test("all distant objects sleep on the next sleep check", async ({ page }) => {
  const scene = await createScene(page);

  const result = await scene.evaluate(({ game, canvas, world, probe, createProbe, destroy }) => {
    try {
      game.camera.x = 300;
      game.sleep.sync();

      const second = createProbe(420);
      const third = createProbe(440);
      const ctx = canvas.canvas.getContext("2d")!;
      const now = performance.now() + 1000;
      const sample = (offset: number) => {
        canvas.events.beforeRender.emit({ ctx, now: now + offset, delta: 0.016 });
        return [probe, second, third].map((go) => go.status.sleeping);
      };

      const initial = sample(0);
      game.camera.x = 0;
      const beforeCheck = sample(999);
      const afterCheck = sample(1000);
      const collides = world.hasCollision(420, 0, 430, 10);
      return { initial, beforeCheck, afterCheck, collides };
    } finally {
      destroy();
    }
  });

  expect(result).toEqual({
    initial: [false, false, false],
    beforeCheck: [false, false, false],
    afterCheck: [true, true, true],
    collides: false
  });
});

test("sleep and wake keep static entries while collision queries filter sleeping objects", async ({ page }) => {
  const scene = await createScene(page);

  const result = await scene.evaluate(({ game, world, createProbe, destroy }) => {
    try {
      game.camera.x = 300;
      const solid = createProbe(420);
      const interact = createProbe(440);
      interact.collision.toInteract();

      let writes = 0;
      for (const tree of [world.statics, world.staticInteracts]) {
        const insert = tree.insert.bind(tree);
        const remove = tree.remove.bind(tree);
        tree.insert = (...args) => {
          writes++;
          return insert(...args);
        };
        tree.remove = (...args) => {
          writes++;
          return remove(...args);
        };
      }

      solid.status.sleep();
      interact.status.sleep();
      const asleep = [
        world.statics.search(420, 0, 430, 10).length,
        world.staticInteracts.search(440, 0, 450, 10).length,
        world.hasCollision(420, 0, 430, 10),
        world.findInteractCollisions(440, 0, 450, 10).length
      ];

      solid.status.wake();
      interact.status.wake();
      const awake = [
        world.hasCollision(420, 0, 430, 10),
        world.findInteractCollisions(440, 0, 450, 10).length
      ];

      return { asleep, awake, writes };
    } finally {
      destroy();
    }
  });

  expect(result).toEqual({
    asleep: [1, 1, false, 0],
    awake: [true, 1],
    writes: 0
  });
});

test("changing sleep settings wakes and resleeps distant objects", async ({ page }) => {
  const scene = await createScene(page);

  const result = await scene.evaluate(({ game, probe, destroy }) => {
    const initial = probe.status.sleeping;

    game.settings.set("sleep", null);
    const disabled = probe.status.sleeping;

    game.settings.set("sleep", { distanceScreens: 2 });
    game.sleep.sync();
    const enabled = probe.status.sleeping;

    destroy();
    return { initial, disabled, enabled };
  });

  expect(result).toEqual({ initial: true, disabled: false, enabled: true });
});

test("distant objects start asleep and resume movement, rendering, and collisions nearby", async ({ page }) => {
  const scene = await createScene(page);

  const result = await scene.evaluate(({ game, canvas, world, probe, initialStaticInsertions, destroy }) => {
    const bounds = [350, 0, 360, 10] as const;
    const asleep = {
      sleeping: probe.status.sleeping,
      collides: world.hasCollision(...bounds)
    };

    game.camera.x = 300;
    game.sleep.sync();

    const awake = {
      sleeping: probe.status.sleeping,
      collides: world.hasCollision(...bounds)
    };

    const ctx = canvas.canvas.getContext("2d")!;
    const frame = { ctx, now: 16, delta: 0.016 };
    canvas.events.beforeRender.emit(frame);
    canvas.events.scene.emit(frame);

    const resumed = { x: probe.x, renderTicks: probe.renderTicks };

    game.camera.x = 0;
    game.sleep.sync();

    canvas.events.beforeRender.emit({ ...frame, now: 32 });
    canvas.events.scene.emit({ ...frame, now: 32 });

    const frozen = { x: probe.x, renderTicks: probe.renderTicks };
    destroy();

    return { initialStaticInsertions, asleep, awake, resumed, frozen };
  });

  expect(result.initialStaticInsertions).toBe(0);
  expect(result.asleep).toEqual({
    sleeping: true,
    collides: false
  });

  expect(result.awake.sleeping).toBe(false);
  expect(result.awake.collides).toBe(true);

  expect(result.resumed.x).toBeGreaterThan(350);
  expect(result.resumed.renderTicks).toBe(1);
  expect(result.frozen).toEqual(result.resumed);
});

test("distance wakeup preserves paused movement", async ({ page }) => {
  const scene = await createScene(page);

  const result = await scene.evaluate(({ game, canvas, probe, destroy }) => {
    probe.movement.pause();
    const initialX = probe.x;

    game.camera.x = 300;
    game.sleep.sync();

    const ctx = canvas.canvas.getContext("2d")!;
    canvas.events.beforeRender.emit({ ctx, now: 100, delta: 1 });
    const pausedX = probe.x;

    probe.movement.resume();
    canvas.events.beforeRender.emit({ ctx, now: 200, delta: 1 });
    const resumedX = probe.x;

    const { sleeping } = probe.status;

    destroy();

    return { initialX, pausedX, resumedX, sleeping };
  });

  expect(result.pausedX).toBe(result.initialX);
  expect(result.resumedX).toBeGreaterThan(result.pausedX);
  expect(result.sleeping).toBe(false);
});

test("the camera target stays awake even outside the viewport", async ({ page }) => {
  const scene = await createScene(page);

  const result = await scene.evaluate(({ game, world, probe, destroy }) => {
    const unbind = game.camera.bindTo(probe);
    game.sleep.sync();

    const { sleeping } = probe.status;
    const collides = world.hasCollision(350, 0, 360, 10);

    unbind();
    destroy();

    return { sleeping, collides };
  });

  expect(result).toEqual({ sleeping: false, collides: true });
});

test("parallax backgrounds sleep by their projected bounds while screen-fixed backgrounds stay awake", async ({ page }) => {
  const scene = await createScene(page);

  const result = await scene.evaluate(({ game, createBackground, destroy }) => {
    const bbox: [number, number, number, number] = [90, 0, 100, 10];
    const parallax = createBackground({ bbox, scrollFactor: [0.25, 1] });
    const fixed = createBackground({ bbox, static: "w" });

    game.camera.x = 400;
    game.sleep.sync();

    const near = { parallax: parallax.status.sleeping, fixed: fixed.status.sleeping };

    game.camera.x = 1600;
    game.sleep.sync();

    const far = { parallax: parallax.status.sleeping, fixed: fixed.status.sleeping };

    game.camera.x = 400;
    game.sleep.sync();

    const returned = { parallax: parallax.status.sleeping, fixed: fixed.status.sleeping };
    destroy();

    return { near, far, returned };
  });

  expect(result.near).toEqual({ parallax: false, fixed: false });
  expect(result.far).toEqual({ parallax: true, fixed: false });
  expect(result.returned).toEqual({ parallax: false, fixed: false });
});

test("waking a background restores its original drawing order", async ({ page }) => {
  const scene = await createScene(page);

  const result = await scene.evaluate(({ game, canvas, createBackground, destroy }) => {
    const bbox: [number, number, number, number] = [90, 0, 100, 10];
    const first = createBackground({ bbox, sleep: false });
    const middle = createBackground({ bbox });
    const last = createBackground({ bbox, sleep: false });

    const drawOrder: string[] = [];
    first.render.on(canvas.events.background, () => drawOrder.push("first"));
    middle.render.on(canvas.events.background, () => drawOrder.push("middle"));
    last.render.on(canvas.events.background, () => drawOrder.push("last"));

    game.camera.x = 1600;
    game.sleep.sync();

    game.camera.x = 0;
    game.sleep.sync();

    const ctx = canvas.canvas.getContext("2d")!;
    canvas.events.background.emit({ ctx, now: 16, delta: 0.016 });

    destroy();

    return drawOrder;
  });

  expect(result).toEqual(["first", "middle", "last"]);
});

test("sleep and wake checks use separate frame time intervals", async ({ page }) => {
  const scene = await createScene(page);

  const result = await scene.evaluate(({ game, canvas, probe, destroy }) => {
    const ctx = canvas.canvas.getContext("2d")!;
    const now = performance.now() + 1000;
    const tick = (time: number) => {
      canvas.events.beforeRender.emit({ ctx, now: time, delta: 0.001 });
    };

    game.camera.x = 300;
    tick(now);
    const awake = !probe.status.sleeping;

    game.camera.x = 0;
    game.settings.set("audio", { master: 0.8, effects: 1, music: 1 });
    tick(now + 750);
    const awakeBeforeInterval = !probe.status.sleeping;

    tick(now + 1000);
    const sleepingAfterInterval = probe.status.sleeping;

    game.camera.x = 300;
    tick(now + 1249);
    const stayedAsleepBeforeNextInterval = probe.status.sleeping;

    tick(now + 1250);
    const wokeAfterNextInterval = !probe.status.sleeping;

    destroy();

    return { awake, awakeBeforeInterval, sleepingAfterInterval, stayedAsleepBeforeNextInterval, wokeAfterNextInterval };
  });

  expect(result).toEqual({
    awake: true,
    awakeBeforeInterval: true,
    sleepingAfterInterval: true,
    stayedAsleepBeforeNextInterval: true,
    wokeAfterNextInterval: true
  });
});

async function createScene(page: Page, options?: Parameters<typeof fixture.createSleepScene>[0]): Promise<JSHandle<SleepScene>> {
  await page.goto("/tests/fixture.html");

  return page.evaluateHandle(async ({ url, options }) => {
    const module = await import(url) as typeof fixture;
    return module.createSleepScene(options);
  }, { url: "/src/engine/game/tests/sleep-fixture.ts", options });
}
