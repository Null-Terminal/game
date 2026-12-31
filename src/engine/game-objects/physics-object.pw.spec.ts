import { expect, test, type JSHandle, type Page } from "@playwright/test";

import { CollisionStatus } from "#engine/game-objects";

import type * as fixture from "#engine/game-objects/physics-object/tests/fixture";
import type { BBoxTuple } from "#engine/rtree";

test("a large step stops at the nearest obstacle", async ({ page }) => {
  const scene = await createScene(page, [
    [5, 0, 6, 10],
    [8, 0, 9, 10]
  ]);

  const result = await scene.evaluate(({ obstacles, createProbe, destroy }) => {
    const object = createProbe();
    const status = object.move(10, 0);

    const result = {
      x: object.x,
      status,
      visits: obstacles.map(({ visits }) => visits)
    };

    destroy();

    return result;
  });

  expect(result.x).toBe(4);
  expect(result.status & CollisionStatus.RightCollision).toBeTruthy();

  expect(result.visits).toEqual([1, 0]);
});

test("a fractional step cannot cross a thinner obstacle", async ({ page }) => {
  const scene = await createScene(page, [[0.5, 0, 0.6, 10]]);

  const result = await scene.evaluate(({ createFractionalProbe, destroy }) => {
    const object = createFractionalProbe();
    const status = object.move(0.5, 0);

    const result = { x: object.x, status };

    destroy();

    return result;
  });

  expect(result.x).toBeCloseTo(0.3, 10);
  expect(result.status & CollisionStatus.RightCollision).toBeTruthy();
});

test("a partial downward move reports landing", async ({ page }) => {
  const scene = await createScene(page, [[0, 0, 10, 1]]);

  const result = await scene.evaluate(({ createProbe, destroy }) => {
    const object = createProbe({ y: 5 });
    const status = object.move(0, -10);

    const result = { y: object.y, status };

    destroy();

    return result;
  });

  expect(result.y).toBe(1);
  expect(result.status & CollisionStatus.BottomCollision).toBeTruthy();
});

test("a one-way platform blocks only a landing from above", async ({ page }) => {
  const scene = await createScene(page, [[3, 3, 7, 4], [9, 0, 10, 10]]);

  const result = await scene.evaluate(({ obstacles, createProbe, destroy }) => {
    try {
      obstacles[0]!.makeOneWay();
      const object = createProbe({ y: 3.25 });

      const side = object.move(20, 0);
      const wallX = object.x;

      object.teleport(4, 0);
      const jump = object.move(0, 8);
      const jumpY = object.y;

      const landing = object.move(0, -10);
      return { side, wallX, jump, jumpY, landing, landingY: object.y };
    } finally {
      destroy();
    }
  });

  expect(result).toEqual({
    side: CollisionStatus.RightCollision,
    wallX: 8,
    jump: CollisionStatus.NoCollision,
    jumpY: 8,
    landing: CollisionStatus.BottomCollision,
    landingY: 4
  });
});

test("an infinite floor keeps the rider's horizontal coordinate finite", async ({ page }) => {
  const scene = await createScene(page, [[-Infinity, 0, Infinity, 1]]);

  const result = await scene.evaluate(({ createTallProbe, destroy }) => {
    const go = createTallProbe({ x: 50, y: 1 });
    const first = go.move(0, -0.5);
    const second = go.move(0, -0.5);

    const result = { x: go.x, y: go.y, first, second };

    destroy();

    return result;
  });

  expect(result.x).toBe(50);
  expect(result.y).toBeCloseTo(1, 2);
  expect(result.first & CollisionStatus.BottomCollision).toBeTruthy();
  expect(result.second & CollisionStatus.BottomCollision).toBeTruthy();
});

test("movement stops at left and upper obstacle edges", async ({ page }) => {
  const scene = await createScene(page, [
    [-5, 0, -4, 10],
    [0, 5, 10, 6]
  ]);

  const result = await scene.evaluate(({ obstacles, createProbe, destroy }) => {
    const object = createProbe();

    const left = object.move(-10, 0);
    const { x } = object;

    object.x = 0;

    const top = object.move(0, 10);

    const result = {
      x,
      y: object.y,
      left,
      top,
      visits: obstacles.map(({ visits }) => visits)
    };

    destroy();

    return result;
  });

  expect(result.x).toBe(-4);
  expect(result.left & CollisionStatus.LeftCollision).toBeTruthy();

  expect(result.y).toBe(4);
  expect(result.top & CollisionStatus.TopCollision).toBeTruthy();

  expect(result.visits).toEqual([1, 1]);
});

test("a second movement controller receives support edges and side collisions from physics", async ({ page }) => {
  const scene = await createScene(page, [[0, 0, 50, 1], [4, 1, 5, 20]]);
  const result = await scene.evaluate(({ createControlledProbe, step, destroy }) => {
    const probe = createControlledProbe();
    try {
      const delta = 1 / 60;
      step(delta, 16);
      probe.stats.onGround = false;
      step(delta, 32);
      step(delta, 48);
      const runningX = probe.x;
      probe.jumpRequested = true;
      step(delta, 64);
      return { steps: probe.steps, runningX, jumpY: probe.y };
    } finally {
      destroy();
    }
  });

  expect(result.steps).toMatchObject([
    { state: "grounded", result: { status: CollisionStatus.BottomCollision, gainedSupport: true, lostSupport: false } },
    { state: "grounded", result: { status: CollisionStatus.BottomCollision, gainedSupport: false, lostSupport: false } },
    { state: "grounded", result: { status: CollisionStatus.BottomCollision, gainedSupport: false, lostSupport: false } },
    { state: "airborne", result: { status: CollisionStatus.RightCollision, gainedSupport: false, lostSupport: true } }
  ]);
  expect(result.steps[0]?.result.impactSpeed).toBeGreaterThan(0);
  expect(result.runningX).toBe(3);
  expect(result.jumpY).toBeGreaterThan(1);
});

test("teleport resets velocity and reports support at the destination as new", async ({ page }) => {
  const scene = await createScene(page, [[0, 0, 50, 1]]);
  const result = await scene.evaluate(({ createControlledProbe, step, destroy }) => {
    const probe = createControlledProbe();

    try {
      step(1 / 60, 16);
      probe.updateStats(() => ({ vx: 60, vy: -100 }));
      probe.teleport(10, 1);
      const { x, y, prevX, prevY, stats: { vx, vy, onGround } } = probe;

      step(1 / 60, 32);

      return { x, y, prevX, prevY, vx, vy, onGround, gainedSupport: probe.steps.map(({ result }) => result.gainedSupport) };

    } finally {
      destroy();
    }
  });

  expect(result).toEqual({ x: 10, y: 1, prevX: 10, prevY: 1, vx: 0, vy: 0, onGround: false, gainedSupport: [true, true] });
});

test("suspension pauses physics independently of sleep and leaves animation running", async ({ page }) => {
  const scene = await createScene(page, [[0, 0, 50, 1]]);
  const result = await scene.evaluate(({ createControlledProbe, step, destroy }) => {
    try {
      const probe = createControlledProbe();
      const { status, motion } = probe;
      const changes: boolean[] = [];
      const draws: number[] = [];
      status.events.suspendChange.on((value) => changes.push(value));
      probe.animation.play(() => ({ draw: ({ now }) => draws.push(now) }));
      const steps: number[] = [];
      const tick = (now: number) => {
        step(1 / 60, now);
        steps.push(probe.steps.length);
      };

      tick(16);
      status.suspend();
      status.suspend();
      probe.jumpRequested = true;
      tick(32);
      status.sleep();
      tick(48);
      status.wake();
      tick(64);
      const held = { x: probe.x, y: probe.y, jump: probe.jumpRequested };

      status.sleep();
      status.resume();
      status.resume();
      tick(80);
      status.wake();
      tick(96);
      const jumped = probe.y > 1 && !probe.jumpRequested;

      status.suspend();
      motion.toKinematic();
      status.resume();
      return { steps, draws, changes, held, jumped, kinematic: motion.kinematic };
    } finally {
      destroy();
    }
  });

  expect(result).toEqual({
    steps: [1, 1, 1, 1, 1, 2],
    draws: [16, 32, 64, 96],
    changes: [true, false, true, false],
    held: { x: 1, y: 1, jump: true },
    jumped: true,
    kinematic: true
  });
});

const fixtureUrl = "/src/engine/game-objects/physics-object/tests/fixture.ts";

async function createScene(page: Page, bounds: BBoxTuple[]): Promise<JSHandle<fixture.MovementScene>> {
  await page.goto("/tests/fixture.html");

  return page.evaluateHandle(async ({ url, bounds }) => {
    const { createMovementScene } = await import(url) as typeof fixture;
    return createMovementScene(bounds);
  }, { url: fixtureUrl, bounds });
}
