import { expect, it, vi } from "vitest";

import { cast } from "#utils/cast";

import { scrollTexture } from "#engine/animation/procedural";

import type { LoadedAnimation } from "#engine/animation";
import type { ObjectRenderPayload } from "#engine/game-objects";

it("scrolls a scaled texture without drawing outside the channel or viewport", () => {
  const image = { width: 10, height: 5 };
  const sounds = {};
  const texture = cast<LoadedAnimation>({ maxWidth: 10, getSpriteFrame: () => image, sounds });
  const flow = scrollTexture(texture, { speed: 10, scale: 2 });
  const driver = flow(cast({}), vi.fn());
  const drawFrame = vi.fn();
  const frame = cast<ObjectRenderPayload>({
    ctx: { canvas: { width: 30, height: 20 }, drawFrame },
    x: 2, y: 0, width: 40, height: 8, elapsed: 1000,
    toCanvasTop: () => 12
  });

  driver.draw(frame);
  expect(driver.sounds).toBe(sounds);
  expect(drawFrame.mock.calls).toEqual([
    [image, 5, 0, 5, 5, 2, 12, 10, 8],
    [image, 0, 0, 9, 5, 12, 12, 18, 8]
  ]);

  frame.x = -40;
  driver.draw(frame);

  frame.x = -Infinity;
  frame.width = Infinity;
  driver.draw(frame);

  expect(drawFrame).toHaveBeenCalledTimes(2);
});
