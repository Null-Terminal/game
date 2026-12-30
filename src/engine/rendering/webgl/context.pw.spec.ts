import { expect, test } from "@playwright/test";

import type * as frames from "#engine/rendering/frame";
import type * as webgl from "#engine/rendering/webgl/context";

const moduleUrl = "/src/engine/rendering/webgl/context.ts";
const frameUrl = "/src/engine/rendering/frame.ts";

test("nested rotations and rectangular clips match Canvas2D away from edges", async ({ page }) => {
  await page.goto("/tests/fixture.html");
  const result = await page.evaluate(async (url) => {
    const { WebGLCanvasContext } = await import(url) as typeof webgl;
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 32;
    const ctx = new WebGLCanvasContext(canvas);
    const reference = new OffscreenCanvas(32, 32).getContext("2d")!;
    const points = [[16, 16], [6, 6], [12, 16], [21, 21], [31, 31]] as const;
    for (const target of [ctx, reference]) {
      target.fillStyle = "#000000";
      target.fillRect(0, 0, 32, 32);
      target.save();
      target.translate(16, 16);
      target.rotate(Math.PI / 4);
      target.beginPath();
      target.rect(-6, -6, 12, 12);
      target.clip();
      target.transform(1, 0, 0, 1, 2, 0);
      target.fillStyle = "#ff0000";
      target.fillRect(-20, -20, 40, 40);
      target.save();
      target.beginPath();
      target.rect(-2, -2, 8, 8);
      target.clip();
      target.fillStyle = "#00ff00";
      target.fillRect(-20, -20, 40, 40);
      target.restore();
      target.restore();
      target.fillStyle = "#0000ff";
      target.fillRect(31, 31, 1, 1);
    }

    const gl = canvas.getContext("webgl2")!;
    const pixels = new Uint8Array(4);
    const actual = points.map(([x, y]) => {
      gl.readPixels(x, 31 - y, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
      return [...pixels];
    });

    const expected = points.map(([x, y]) => [...reference.getImageData(x, y, 1, 1).data]);
    ctx.destroy();
    return { actual, expected };
  }, moduleUrl);

  expect(result.actual).toEqual(result.expected);
});

test("drawFrame, alpha and rectangular clipping use the expected pixels", async ({ page }) => {
  await page.goto("/tests/fixture.html");

  const result = await page.evaluate(async ({ moduleUrl, frameUrl }) => {
    const { WebGLCanvasContext } = await import(moduleUrl) as typeof webgl;
    const { ProceduralFrame } = await import(frameUrl) as typeof frames;
    const image = new ProceduralFrame(2, 1, (sourceContext) => {
      sourceContext.fillStyle = "#ff0000";
      sourceContext.fillRect(0, 0, 1, 1);
      sourceContext.fillStyle = "#0000ff";
      sourceContext.fillRect(1, 0, 1, 1);
    });

    const canvas = document.createElement("canvas");
    canvas.width = 8;
    canvas.height = 4;

    const ctx = new WebGLCanvasContext(canvas);
    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, 8, 4);

    ctx.save();
    ctx.beginPath();
    ctx.rect(2, 0, 2, 4);
    ctx.clip();
    ctx.drawFrame(image, 1, 0, 4, 4);
    ctx.restore();

    ctx.globalAlpha = 0.5;
    ctx.fillStyle = "#000000";
    ctx.fillRect(6, 0, 2, 4);

    const gl = canvas.getContext("webgl2")!;
    const pixels = new Uint8Array(8 * 4 * 4);
    gl.readPixels(0, 0, 8, 4, gl.RGBA, gl.UNSIGNED_BYTE, pixels);

    const colorAt = (x: number) => Array.from(pixels.slice((3 * 8 + x) * 4, (3 * 8 + x + 1) * 4));
    const colors = [colorAt(0), colorAt(2), colorAt(3), colorAt(4), colorAt(6)];

    ctx.destroy();

    return colors;
  }, { moduleUrl, frameUrl });

  expect(result).toEqual([
    [255, 255, 255, 255],
    [255, 0, 0, 255],
    [0, 0, 255, 255],
    [255, 255, 255, 255],
    [128, 128, 128, 255]
  ]);
});

test("uploads a baked frame with premultiplied alpha and preserves row order", async ({ page }) => {
  await page.goto("/tests/fixture.html");

  const result = await page.evaluate(async ({ moduleUrl, frameUrl }) => {
    const { WebGLCanvasContext } = await import(moduleUrl) as typeof webgl;
    const { ProceduralFrame } = await import(frameUrl) as typeof frames;
    const image = new ProceduralFrame(1, 2, (sourceContext) => {
      sourceContext.fillStyle = "rgba(255, 0, 0, 0.25)";
      sourceContext.fillRect(0, 0, 1, 1);
    });

    const canvas = document.createElement("canvas");
    canvas.width = 1;
    canvas.height = 2;
    const ctx = new WebGLCanvasContext(canvas);
    ctx.fillStyle = "#000";
    ctx.fillRect(0, 0, 1, 2);
    ctx.drawFrame(image, 0, 0);

    const gl = canvas.getContext("webgl2")!;
    const pixels = new Uint8Array(8);
    gl.readPixels(0, 0, 1, 2, gl.RGBA, gl.UNSIGNED_BYTE, pixels);

    ctx.destroy();
    return Array.from(pixels);
  }, { moduleUrl, frameUrl });

  expect(result).toEqual([0, 0, 0, 255, 64, 0, 0, 255]);
});

test("preloads a texture without drawing and reuses it on the first draw", async ({ page }) => {
  await page.goto("/tests/fixture.html");

  const result = await page.evaluate(async ({ moduleUrl, frameUrl }) => {
    const { WebGLCanvasContext } = await import(moduleUrl) as typeof webgl;
    const { ProceduralFrame } = await import(frameUrl) as typeof frames;
    const image = new ProceduralFrame(1, 1, (sourceContext) => {
      sourceContext.fillStyle = "#ff0000";
      sourceContext.fillRect(0, 0, 1, 1);
    });

    const canvas = document.createElement("canvas");
    canvas.width = 1;
    canvas.height = 1;
    const ctx = new WebGLCanvasContext(canvas);
    const gl = canvas.getContext("webgl2")!;
    const readPixel = () => {
      const pixel = new Uint8Array(4);
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
      return Array.from(pixel);
    };

    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, 1, 1);
    ctx.preloadTexture(image);
    ctx.preloadTexture(image);
    const preloaded = { uploads: ctx.textureStats.uploads, pixel: readPixel() };
    ctx.drawFrame(image, 0, 0);
    const drawn = { uploads: ctx.textureStats.uploads, pixel: readPixel() };

    ctx.destroy();
    return { preloaded, drawn };
  }, { moduleUrl, frameUrl });

  expect(result).toEqual({
    preloaded: { uploads: 1, pixel: [255, 255, 255, 255] },
    drawn: { uploads: 1, pixel: [255, 0, 0, 255] }
  });
});

test("recovers after WebGL context loss", async ({ page }) => {
  await page.goto("/tests/fixture.html");

  const result = await page.evaluate(async ({ moduleUrl, frameUrl }) => {
    const { WebGLCanvasContext } = await import(moduleUrl) as typeof webgl;
    const { ProceduralFrame } = await import(frameUrl) as typeof frames;
    const canvas = document.createElement("canvas");
    canvas.width = 2;
    canvas.height = 2;
    document.body.append(canvas);

    const ctx = new WebGLCanvasContext(canvas);
    const gl = canvas.getContext("webgl2")!;
    const extension = gl.getExtension("WEBGL_lose_context");

    if (extension == null) {
      ctx.destroy();

      return "unsupported";
    }

    let bakes = 0;
    const image = new ProceduralFrame(2, 2, (sourceContext) => {
      bakes++;
      sourceContext.fillStyle = "#ff0000";
      sourceContext.fillRect(0, 0, 2, 2);
    });

    ctx.drawFrame(image, 0, 0);

    const lost = new Promise<void>((resolve) => {
      canvas.addEventListener("webglcontextlost", () => resolve(), { once: true });
    });

    extension.loseContext();

    await Promise.race([
      lost,
      new Promise<never>((_, reject) => {
        setTimeout(() => reject(new Error("context loss event missing")), 3000);
      })
    ]);

    await new Promise((resolve) => setTimeout(resolve, 100));

    const restored = new Promise<void>((resolve) => {
      canvas.addEventListener("webglcontextrestored", () => resolve(), { once: true });
    });

    extension.restoreContext();

    await Promise.race([
      restored,
      new Promise<never>((_, reject) => {
        setTimeout(() => reject(new Error("context restore event missing")), 3000);
      })
    ]);

    ctx.drawFrame(image, 0, 0);

    const pixel = new Uint8Array(4);
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
    ctx.destroy();

    return { pixel: [...pixel], bakes };
  }, { moduleUrl, frameUrl });

  if (result !== "unsupported") {
    expect(result).toEqual({ pixel: [255, 0, 0, 255], bakes: 2 });
  }
});

test("source rectangles and transforms place pixels correctly", async ({ page }) => {
  await page.goto("/tests/fixture.html");

  const result = await page.evaluate(async ({ moduleUrl, frameUrl }) => {
    const { WebGLCanvasContext } = await import(moduleUrl) as typeof webgl;
    const { ProceduralFrame } = await import(frameUrl) as typeof frames;
    const image = new ProceduralFrame(2, 1, (sourceContext) => {
      sourceContext.fillStyle = "red";
      sourceContext.fillRect(0, 0, 1, 1);
      sourceContext.fillStyle = "blue";
      sourceContext.fillRect(1, 0, 1, 1);
    });

    const canvas = document.createElement("canvas");
    canvas.width = 4;
    canvas.height = 4;

    const ctx = new WebGLCanvasContext(canvas);
    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = "white";
    ctx.fillRect(0, 0, 4, 4);

    ctx.drawFrame(image, 1, 0, 1, 1, 0, 0, 1, 1);
    ctx.setTransform(0, 1, -1, 0, 4, 0);
    ctx.drawFrame(image, 0, 0, 1, 1, 0, 0, 1, 1);

    const gl = canvas.getContext("webgl2")!;
    const pixels = new Uint8Array(4 * 4 * 4);
    gl.readPixels(0, 0, 4, 4, gl.RGBA, gl.UNSIGNED_BYTE, pixels);

    const colorAt = (x: number, y: number) => {
      const index = ((3 - y) * 4 + x) * 4;
      return Array.from(pixels.slice(index, index + 4));
    };

    const colors = [colorAt(0, 0), colorAt(3, 0), colorAt(2, 0)];
    ctx.destroy();

    return colors;
  }, { moduleUrl, frameUrl });

  expect(result).toEqual([
    [0, 0, 255, 255],
    [255, 0, 0, 255],
    [255, 255, 255, 255]
  ]);
});

test("reuses rasterized text and releases old text textures", async ({ page }) => {
  await page.goto("/tests/fixture.html");

  const result = await page.evaluate(async (url) => {
    const { WebGLCanvasContext } = await import(url) as typeof webgl;
    const canvas = document.createElement("canvas");
    canvas.width = 64;
    canvas.height = 24;

    const ctx = new WebGLCanvasContext(canvas);
    ctx.fillStyle = "white";
    ctx.font = "12px sans-serif";

    ctx.fillText("A", 2, 20);
    const first = ctx.textureStats;

    ctx.fillText("A", 2, 20);
    const repeated = ctx.textureStats;

    for (let index = 0; index < 128; index++) {
      ctx.fillText(String(index), 2, 20);
    }

    const afterEviction = ctx.textureStats;
    ctx.clearTextures();
    const afterClear = ctx.textureStats;

    ctx.fillText("127", 2, 20);
    const afterReload = ctx.textureStats;
    ctx.destroy();

    return { first, repeated, afterEviction, afterClear, afterReload };
  }, moduleUrl);

  expect(result.first.entries).toBe(1);
  expect(result.repeated.uploads).toBe(result.first.uploads);
  expect(result.afterEviction.entries).toBe(128);
  expect(result.afterEviction.uploads).toBe(129);
  expect(result.afterClear.entries).toBe(0);
  expect(result.afterReload.uploads).toBe(130);
});

test("demo uses the WebGL2 renderer by default", async ({ page }) => {
  await page.goto("/game.html");
  await expect(page.locator("#loading")).toBeHidden();

  const active = await page.locator("#game").evaluate((canvas: HTMLCanvasElement) => {
    const gl = canvas.getContext("webgl2");
    return gl != null && !gl.isContextLost();
  });

  expect(active).toBe(true);
});
