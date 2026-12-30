import { expect, it } from "vitest";

import { cast } from "#utils/cast";

import { EventEmitter, handler } from "#lib/event-emitter";

import { Camera } from "#engine/game/camera";

import type { Game } from "#engine/game";
import type { PhysicsObject } from "#engine/game-objects";

function createGame(): Game {
  const { events } = new EventEmitter({ background: handler<void>() });
  return cast<Game>({ canvas: { events, width: 200, height: 100 } });
}

function createFollowingCamera(): Camera {
  const camera = new Camera({
    smoothness: 1,
    deadZone: { left: 25, right: 25, top: 20, bottom: 20 }
  });

  camera.mount(createGame());
  camera.bindTo(cast<PhysicsObject>({ x: 175, y: 85, width: 10, height: 10 }));
  return camera;
}

it("requires a mounted camera and prevents mounting it twice", () => {
  using camera = new Camera();
  const game = createGame();

  expect(() => camera.game).toThrow("not mounted");
  expect(() => camera.canvas).toThrow("not mounted");
  expect(() => camera.focus(0, 0)).toThrow("not mounted");
  camera.mount(game);

  const { game: mountedGame, canvas } = camera;
  expect(mountedGame).toBe(game);
  expect(canvas).toBe(game.canvas);
  expect(() => camera.mount(game)).toThrow("already mounted");
});

it("focus and following constrain the viewport after resizing", () => {
  using camera = createFollowingCamera();
  const { canvas } = camera;
  camera.override({ bounds: { left: -20, right: 250, bottom: -10, top: 130 } });

  camera.focus(-500, -500);
  expect([camera.x, camera.y]).toEqual([-20, -10]);

  camera.focus(500, 500);
  expect([camera.x, camera.y]).toEqual([50, 30]);

  canvas.width = 220;
  canvas.height = 120;
  camera.update();
  expect([camera.x, camera.y]).toEqual([30, 10]);

  canvas.width = 300;
  canvas.height = 160;
  camera.update();
  expect([camera.x, camera.y]).toEqual([-35, -20]);
});

it("the dead zone keeps the same proportions when the canvas is resized", () => {
  using camera = createFollowingCamera();
  const { canvas } = camera;

  camera.update();
  expect([camera.x, camera.y]).toEqual([30, 10]);

  camera.x = 0;
  camera.y = 0;
  canvas.width = 400;
  canvas.height = 200;
  camera.update();
  expect([camera.x, camera.y]).toEqual([0, 0]);
});

it("measures pixel margins from the edges of the target on both axes", () => {
  using camera = createFollowingCamera();
  const margin = { left: 60, right: 60, top: 25, bottom: 25 };
  camera.override({ margin });
  margin.right = 0;
  camera.update();
  expect([camera.x, camera.y]).toEqual([45, 20]);

  camera.bindTo(cast<PhysicsObject>({ x: 0, y: 0, width: 10, height: 10 }));
  camera.update();
  expect([camera.x, camera.y]).toEqual([-60, -25]);
});

it("keeps oversized margins within the dead zone and resolves overlaps without oscillation", () => {
  using camera = createFollowingCamera();
  camera.override({ margin: { bottom: 160 } });
  camera.y = 90;
  camera.update();
  expect(camera.y).toBe(10);

  camera.override({ margin: { top: 160, left: 200, right: 200 } });
  camera.update();
  expect([camera.x, camera.y]).toEqual([80, 40]);
  camera.update();
  expect([camera.x, camera.y]).toEqual([80, 40]);
});

it("restores nested camera overrides when a using scope throws", async () => {
  const camera = new Camera({ bounds: { bottom: 0 }, deadZone: { left: 10 } });
  const run = async () => {
    using arena = camera.override({ bounds: { bottom: -1200, top: 160 }, smoothness: 0.2 });
    expect(camera.options.bounds).toEqual({ bottom: -1200, top: 160 });
    {
      using cutscene = camera.override({ smoothness: 0.05, deadZone: { top: 15 } });
      expect(cutscene).not.toBe(arena);
      await Promise.resolve();
      expect(camera.options.smoothness).toBe(0.05);
      expect(camera.options.deadZone).toEqual({ left: 10, right: 25, top: 15, bottom: 25 });
    }

    expect(camera.options.smoothness).toBe(0.2);
    throw new Error("cancelled");
  };

  await expect(run()).rejects.toThrow("cancelled");
  expect(camera.options.bounds).toEqual({ bottom: 0 });
  expect(camera.options.smoothness).toBe(Camera.DEFAULT_SMOOTHNESS);
});

it("allows independent disposals and preserves newer overrides", () => {
  const camera = new Camera({ margin: { bottom: 10 } });
  const first = camera.override({ bounds: { left: 20 }, margin: { bottom: 90, left: 5 } });
  const second = camera.override({ bounds: { right: 70 }, margin: { bottom: 0, right: 7 } });
  first[Symbol.dispose]();
  first[Symbol.dispose]();
  expect(camera.options.bounds).toEqual({ right: 70 });
  expect(camera.options.margin).toEqual({ left: 0, right: 7, top: 0, bottom: 0 });
  second[Symbol.dispose]();
  expect(camera.options.margin.bottom).toBe(10);
  expect(camera.options.bounds).toEqual({});
});

it("rejects invalid overrides without changing camera options", () => {
  const camera = new Camera();
  const original = camera.options;
  expect(() => camera.override({ deadZone: { top: 95 } })).toThrow(RangeError);
  expect(() => camera.override({ bounds: { bottom: 1, top: 0 } })).toThrow(RangeError);
  for (const bottom of [-1, Infinity, NaN]) {
    expect(() => camera.override({ margin: { bottom } })).toThrow(RangeError);
  }
  expect(camera.options).toBe(original);
});

it("keeps opposite edges valid when an earlier override expires first", () => {
  const camera = new Camera({ bounds: { bottom: 0 } });
  const first = camera.override({ bounds: { bottom: -200 }, deadZone: { top: 5 } });
  expect(() => camera.override({ bounds: { top: -50 } })).toThrow(RangeError);
  expect(() => camera.override({ deadZone: { bottom: 90 } })).toThrow(RangeError);

  const second = camera.override({ bounds: { bottom: -150, top: -50 } });
  first[Symbol.dispose]();
  expect(camera.options.bounds).toEqual({ bottom: -150, top: -50 });
  second[Symbol.dispose]();
  expect(camera.options.bounds).toEqual({ bottom: 0 });
});
