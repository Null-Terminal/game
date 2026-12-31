import { describe, expect, it, vi } from "vitest";

import { cast } from "#utils/cast";

import { AnimationDefinition, type AnimationOrder } from "#lib/animation-definition";

import { LoadedAnimation } from "#engine/animation";
import { BitmapAnimationDriver } from "#engine/game-objects/game-object/animation/bitmap-driver";
import { AnimationInstance } from "#engine/game-objects/game-object/animation/instance";

import type { GameObject } from "#engine/game-objects/game-object";
import type { BitmapRenderPayload } from "#engine/game-objects/game-object/render";

describe("BitmapAnimationDriver", () => {
  it.each([
    { order: "forward", loopFrom: 1, frames: [0, 1, 2] },
    { order: "ping-pong", loopFrom: 0, frames: [0, 1, 2, 1, 0] },
    { order: "ping-pong", loopFrom: 1, frames: [0, 1, 2, 1] }
  ] as const)("holds the last frame of $order with loopFrom $loopFrom", ({ order, loopFrom, frames }) => {
    const { driver, instance, draw, emit } = createDriver(order, loopFrom);

    for (const [index, frame] of frames.entries()) {
      expect(draw()).toBe(frame);
      driver.advance((index + 1) * 100 - 1);
      expect(instance.finished).toBe(false);
      expect(draw()).toBe(frame);
      driver.advance((index + 1) * 100);
    }

    expect(instance.finished).toBe(true);
    expect(draw()).toBe(frames.at(-1));
    expect(emit).toHaveBeenCalledTimes(frames.length * 2);
  });

  it("rounds bitmap coordinates and emits frame events only on advance", () => {
    const { driver, emit } = createDriver("forward", 0);
    const frame = cast<BitmapRenderPayload>({ x: 1.6, y: -2.3 });

    driver.draw(frame);
    expect([frame.x, frame.y]).toEqual([2, -2]);
    expect(emit).not.toHaveBeenCalled();

    driver.advance(100);
    expect(emit).toHaveBeenCalledWith("0");
  });

  it("counts random displays even when the same frame repeats without drawing", () => {
    const random = vi.spyOn(Math, "random").mockReturnValue(0.5);

    try {
      const { driver, instance } = createDriver("random", 0);
      driver.advance(100);
      driver.advance(200);
      driver.advance(299);
      expect(instance.finished).toBe(false);

      driver.advance(300);
      driver.advance(400);
      expect(instance.finished).toBe(true);
      expect(random).toHaveBeenCalledTimes(3);
    } finally {
      random.mockRestore();
    }
  });
});

function createDriver(order: AnimationOrder, loopFrom: number) {
  const definition = new AnimationDefinition({
    params: { order, loopFrom },
    sprites: [0, 1, 2].map((x) => ({ x, y: 0, width: 1, height: 1, duration: 100, spriteId: String(x) }))
  });

  const animation = new LoadedAnimation(cast<ImageBitmap>({}), definition);
  animation.name = "test";

  const emit = vi.fn();
  const go = cast<GameObject>({
    animation: { events: { test: { emit } } },
    render: { drawBitmap() {} }
  });

  const instance = new AnimationInstance(go, animation, { once: true });
  const driver = new BitmapAnimationDriver(instance, animation);

  return {
    driver, instance, emit,
    draw() {
      const frame = cast<BitmapRenderPayload>({});
      driver.draw(frame);
      return frame.frameIndex;
    }
  };
}
