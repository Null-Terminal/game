import { expect, test, type JSHandle, type Page } from "@playwright/test";

import type * as fixture from "#engine/animation/tests/fixture";

test("sprite frames keep source pixels and cache each effect separately", async ({ page }) => {
  const scene = await createScene(page);

  const result = await scene.evaluate(({ animation, pixel, destroy }) => {
    const effects = { flipX: false };
    const frames = animation.getSpriteFrames(effects);
    const original = animation.getSpriteFrame(0);
    const cached = animation.getSpriteFrame(0);
    effects.flipX = true;
    const flipped = animation.getSpriteFrame(0, effects);

    const result = {
      cached: original === cached,
      sharedFrames: frames.get(0) === original && frames === animation.getSpriteFrames(),
      stillMatches: frames.matches(effects),
      separateEffect: original !== flipped,
      originalLeft: pixel(original, 0, 0),
      originalRight: pixel(original, 3, 0),
      flippedLeft: pixel(flipped, 0, 0)
    };

    destroy();

    return result;
  });

  expect(result).toEqual({
    cached: true,
    sharedFrames: true,
    stillMatches: false,
    separateEffect: true,
    originalLeft: [255, 0, 0],
    originalRight: [0, 255, 0],
    flippedLeft: [0, 255, 0]
  });
});

test("a repeat region uses only its selected fragment", async ({ page }) => {
  const scene = await createScene(page);

  const result = await scene.evaluate(({ animation, pixel, destroy }) => {
    const frames = animation.getPatternFrames(32, 32);
    const repeatFrames = animation.getPatternFrames(32, 32, "width");
    const wholeFrame = animation.getPatternFrame(0, 32, 32);
    const fragment = animation.getPatternFrame(0, 32, 32, "width");

    const result = {
      sharedFrames: frames.get(0) === wholeFrame && repeatFrames.get(0) === fragment,
      sameSizeClass: frames === animation.getPatternFrames(48, 48),
      differentSize: frames !== animation.getPatternFrames(64, 32),
      differentAxis: repeatFrames !== animation.getPatternFrames(32, 32, "height"),
      differentEffects: frames !== animation.getPatternFrames(32, 32, { opacity: 0.5 }),
      wholeFrameAtGreen: pixel(wholeFrame, 3, 0),
      wholeFrameAtNextCell: pixel(wholeFrame, 4, 0),
      fragmentAtFormerGreen: pixel(fragment, 3, 0),
      fragmentAtFarEdge: pixel(fragment, 31, 31)
    };

    destroy();

    return result;
  });

  expect(result).toEqual({
    sharedFrames: true,
    sameSizeClass: true,
    differentSize: true,
    differentAxis: true,
    differentEffects: true,
    wholeFrameAtGreen: [0, 255, 0],
    wholeFrameAtNextCell: [255, 0, 0],
    fragmentAtFormerGreen: [255, 0, 0],
    fragmentAtFarEdge: [255, 0, 0]
  });
});

const fixtureUrl = "/src/engine/animation/tests/fixture.ts";

async function createScene(page: Page): Promise<JSHandle<fixture.FrameScene>> {
  await page.goto("/tests/fixture.html");

  return page.evaluateHandle(async (url) => {
    const { createFrameScene } = await import(url) as typeof fixture;
    return createFrameScene();
  }, fixtureUrl);
}
