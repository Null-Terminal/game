import { expect, test, type JSHandle, type Page } from "@playwright/test";

import type * as fixture from "#engine/animation/tests/fixture";
import type * as webgl from "#engine/rendering/webgl/context";

test("sprite frames keep source pixels and cache each effect separately", async ({ page }) => {
  const scene = await createScene(page);

  const result = await scene.evaluate(({ animation, pixel, destroy }) => {
    const effects = { flipX: false };
    const frames = animation.getSpriteFrames(effects);
    const original = animation.getSpriteFrame(0);
    const cached = animation.getSpriteFrame(0);
    effects.flipX = true;
    const flipped = animation.getSpriteFrame(0, effects);
    const bitmap = original.getBitmap();

    const result = {
      cached: original === cached,
      cachedBitmap: bitmap === cached.getBitmap(),
      sharedFrames: frames.get(0) === original && frames === animation.getSpriteFrames(),
      stillMatches: frames.matches(effects),
      separateEffect: original !== flipped,
      originalLeft: pixel(bitmap, 0, 0),
      originalRight: pixel(bitmap, 3, 0),
      flippedLeft: pixel(flipped.getBitmap(), 0, 0)
    };

    destroy();

    return result;
  });

  expect(result).toEqual({
    cached: true,
    cachedBitmap: true,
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
    const wholeBitmap = wholeFrame.getBitmap();
    const fragmentBitmap = fragment.getBitmap();

    const result = {
      sharedFrames: frames.get(0) === wholeFrame && repeatFrames.get(0) === fragment,
      sameSizeClass: frames === animation.getPatternFrames(48, 48),
      differentSize: frames !== animation.getPatternFrames(64, 32),
      differentAxis: repeatFrames !== animation.getPatternFrames(32, 32, "height"),
      differentEffects: frames !== animation.getPatternFrames(32, 32, { opacity: 0.5 }),
      wholeFrameAtGreen: pixel(wholeBitmap, 3, 0),
      wholeFrameAtNextCell: pixel(wholeBitmap, 4, 0),
      fragmentAtFormerGreen: pixel(fragmentBitmap, 3, 0),
      fragmentAtFarEdge: pixel(fragmentBitmap, 31, 31)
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

test("WebGL preloads animation frames and rebuilds an evicted pattern without creating a bitmap", async ({ page }) => {
  const scene = await createScene(page);
  const contextUrl = "/src/engine/rendering/webgl/context.ts";

  const result = await scene.evaluate(async ({ animation, destroy }, url) => {
    const { WebGLCanvasContext } = await import(url) as typeof webgl;
    const sprite = animation.getSpriteFrame(0);
    const pattern = animation.getPatternFrame(0, 32, 32, "width");

    for (const frame of [sprite, pattern]) {
      Object.defineProperty(frame, "getBitmap", { value: () => { throw new Error("Unexpected frame bitmap"); } });
    }

    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 4;
    const ctx = new WebGLCanvasContext(canvas);
    const gl = canvas.getContext("webgl2")!;
    const pixel = () => {
      const rgba = new Uint8Array(4);
      gl.readPixels(3, 3, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, rgba);
      return [...rgba];
    };

    try {
      ctx.preloadTexture(sprite);
      ctx.preloadTexture(pattern);
      ctx.drawFrame(sprite, 0, 0);
      const spritePixel = pixel();
      const uploadsAfterDraw = ctx.textureStats.uploads;

      ctx.clearTextures();
      ctx.drawFrame(pattern, 0, 0, 4, 4, 0, 0, 4, 4);
      return { spritePixel, patternPixel: pixel(), uploadsAfterDraw, uploadsAfterClear: ctx.textureStats.uploads };

    } finally {
      ctx.destroy();
      destroy();
    }
  }, contextUrl);

  expect(result).toEqual({
    spritePixel: [0, 255, 0, 255],
    patternPixel: [255, 0, 0, 255],
    uploadsAfterDraw: 2,
    uploadsAfterClear: 3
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
