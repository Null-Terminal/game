import { expect, test, type JSHandle, type Page } from "@playwright/test";

import type * as AudioModule from "#engine/audio";
import type * as CanvasModule from "#engine/game/render-canvas";
import type { RenderContext, RenderFrame } from "#engine/rendering";

import type * as LightningModule from "#game/background/sky-object/lightning";
import type * as PresetsModule from "#game/background/sky-object/presets";
import type * as fixture from "#game/background/sky-object/tests/fixture";

test("moon and cloud groups have their own inspection bounds", async ({ page }) => {
  const scene = await createScene(page, "dusk");

  const result = await scene.evaluate(({ sky, canvas, render, destroy }) => {
    canvas.width = 2048;
    sky.options.debug = { bounds: true, inspect: true };

    const ctx = canvas.canvas.getContext("2d")!;
    const originalStroke = ctx.strokeRect;
    const originalTable = console.table;
    const bounds: { x: number; y: number; width: number; height: number; color: string }[] = [];
    const tables: unknown[][] = [];

    ctx.strokeRect = function (x, y, width, height) {
      bounds.push({ x, y, width, height, color: String(this.strokeStyle) });
      return originalStroke.call(this, x, y, width, height);
    };
    console.table = (rows) => tables.push(rows);

    try {
      render(16);

      const rect = canvas.canvas.getBoundingClientRect();

      for (const color of ["#ffe18c", "#90d7f0"]) {
        const target = bounds.find((entry) => entry.color === color)!;

        canvas.canvas.dispatchEvent(new MouseEvent("click", {
          clientX: rect.left + (target.x + target.width / 2) * rect.width / canvas.width,
          clientY: rect.top + (target.y + target.height / 2) * rect.height / canvas.height,
          ctrlKey: true
        }));
      }

    } finally {
      ctx.strokeRect = originalStroke;
      console.table = originalTable;
      destroy();
    }

    return { bounds, tables };
  });

  expect(result.bounds.some(({ color }) => color === "#ffe18c")).toBe(true);
  expect(result.bounds.some(({ color }) => color === "#90d7f0")).toBe(true);
  expect(result.tables[0]).toContainEqual(expect.objectContaining({ part: "moon" }));
  expect(result.tables[1]).toContainEqual(expect.objectContaining({ part: expect.stringMatching(/^cloud /) }));
});

test("cloud bounds become available when debug is enabled after the sky is built", async ({ page }) => {
  const scene = await createScene(page, "dusk");

  const result = await scene.evaluate(({ sky, canvas, render, destroy }) => {
    try {
      canvas.width = 2048;
      render(16);

      const withoutDebug = sky.render.getCloudBounds().length;

      sky.options.debug = { bounds: true };
      render(32);

      return { withoutDebug, withDebug: sky.render.getCloudBounds().length };

    } finally {
      destroy();
    }
  });

  expect(result.withoutDebug).toBe(0);
  expect(result.withDebug).toBeGreaterThan(0);
});

test("dynamic effects can disable and restore clouds, lightning and thunder", async ({ page }) => {
  const scene = await createScene(page);

  const result = await scene.evaluate(async ({ sky, canvas, render, destroy }) => {
    const audioUrl = "/src/engine/audio.ts";
    const { getAudioContext } = await import(audioUrl) as typeof AudioModule;
    const context = getAudioContext();
    const createBufferSource = context.createBufferSource.bind(context);
    let thunderStarts = 0;

    context.createBufferSource = () => {
      const source = createBufferSource();
      const start = source.start.bind(source);
      source.start = () => {
        thunderStarts++;
        start();
      };
      return source;
    };

    try {
      canvas.width = 2048;
      sky.options.debug = { bounds: true };
      render(16);
      const cloudsBefore = sky.render.getCloudBounds().length;

      sky.game.settings.set("dynamicEffects", false);
      render(1301);
      const cloudsDisabled = sky.render.getCloudBounds().length;
      const lightningDisabled = sky.render.lightningBounds;
      const thunderDisabled = thunderStarts;

      sky.game.settings.set("dynamicEffects", true);
      render(1302);

      return {
        cloudsBefore,
        cloudsDisabled,
        lightningDisabled,
        thunderDisabled,
        cloudsRestored: sky.render.getCloudBounds().length,
        lightningRestored: sky.render.lightningBounds != null,
        thunderRestored: thunderStarts
      };

    } finally {
      context.createBufferSource = createBufferSource;
      destroy();
    }
  });

  expect(result.cloudsBefore).toBeGreaterThan(0);
  expect(result.cloudsDisabled).toBe(0);
  expect(result.lightningDisabled).toBeNull();
  expect(result.thunderDisabled).toBe(0);
  expect(result.cloudsRestored).toBeGreaterThan(0);
  expect(result.lightningRestored).toBe(true);
  expect(result.thunderRestored).toBe(1);
});

test("lightning is inspectable only during a visible strike", async ({ page }) => {
  const scene = await createScene(page);

  const result = await scene.evaluate(({ sky, canvas, render, destroy }) => {
    sky.options.debug = { bounds: true, inspect: true };

    const ctx = canvas.canvas.getContext("2d")!;
    const originalStroke = ctx.strokeRect;
    const originalTable = console.table;
    const lightning: { x: number; y: number; width: number; height: number }[] = [];
    let rows: unknown[] = [];

    ctx.strokeRect = function (x, y, width, height) {
      if (this.strokeStyle === "#b8e9ff") {
        lightning.push({ x, y, width, height });
      }

      return originalStroke.call(this, x, y, width, height);
    };
    console.table = (value) => { rows = value; };

    try {
      render(1);
      const beforeStrike = lightning.length;
      render(1301);

      const target = lightning[0];

      if (target != null) {
        const rect = canvas.canvas.getBoundingClientRect();
        canvas.canvas.dispatchEvent(new MouseEvent("click", {
          clientX: rect.left + (target.x + target.width / 2) * rect.width / canvas.width,
          clientY: rect.top + (target.y + target.height / 2) * rect.height / canvas.height,
          ctrlKey: true
        }));
      }

      return { beforeStrike, lightning, rows };

    } finally {
      ctx.strokeRect = originalStroke;
      console.table = originalTable;
      destroy();
    }
  });

  expect(result.beforeStrike).toBe(0);
  expect(result.lightning.length).toBeGreaterThan(0);
  expect(result.rows).toContainEqual(expect.objectContaining({ part: "lightning" }));
});

test("lightning reuses cropped strikes and shared lighting textures", async ({ page }) => {
  await page.goto("/tests/fixture.html");

  const result = await page.evaluate(async ({ canvasUrl, lightningUrl }) => {
    const [{ RenderCanvas }, { Lightning }] = await Promise.all([
      import(canvasUrl) as Promise<typeof CanvasModule>,
      import(lightningUrl) as Promise<typeof LightningModule>
    ]);

    const canvas = new RenderCanvas(document.getElementById("game") as HTMLCanvasElement, {
      width: 320, height: 240, backend: "webgl"
    });

    const options = {
      seed: 123,
      initialDelay: 0,
      interval: [1000, 1000],
      duration: [240, 240],
      strength: [1, 1],
      doubleFlashChance: 0,
      branches: [1, 3],
      horizontalRange: [0, 1]
    } as const;

    const releaseFrame = (image: RenderFrame | null) => canvas.releaseFrame(image);
    const defaults = new Lightning(options, releaseFrame).options;
    const lightning = new Lightning({ ...options, poolSize: 4, lightTextureSize: 128 }, releaseFrame);

    try {
      const ctx = await new Promise<RenderContext>((resolve) => {
        canvas.events.beforeRender.once((frame) => resolve(frame.ctx));
      });

      canvas.stop();

      const samples: { entries: number; bytes: number; uploads: number }[] = [];
      const sample = () => {
        const { entries, bytes, uploads } = canvas.textureStats!;
        samples.push({ entries, bytes, uploads });
      };

      lightning.resize();
      const firstBounds = lightning.draw(ctx, 0, 320, 240, true);
      sample();

      for (const elapsed of [1100, 2200, 3300]) {
        lightning.draw(ctx, elapsed, 320, 240);
        sample();
      }

      const reusedBounds = lightning.draw(ctx, 4400, 320, 240, true);
      sample();

      canvas.width = 400;
      canvas.height = 300;
      lightning.resize();
      sample();

      lightning.draw(ctx, 5500, 400, 300);
      sample();
      lightning.clear();
      sample();

      return { samples, firstBounds, reusedBounds, defaults };
    } finally {
      lightning.clear();
      canvas.destroy();
    }
  }, {
    canvasUrl: "/src/engine/game/render-canvas.ts",
    lightningUrl: "/src/game/background/sky-object/lightning.ts"
  });

  expect(result.defaults).toMatchObject({ poolSize: 10, lightTextureSize: 256 });
  expect(result.firstBounds).not.toBeNull();
  expect(result.reusedBounds).toEqual(result.firstBounds);
  expect(result.samples.map(({ entries }) => entries)).toEqual([3, 4, 5, 6, 6, 2, 3, 0]);
  expect(result.samples.map(({ uploads }) => uploads)).toEqual([3, 4, 5, 6, 6, 6, 7, 7]);
  const sharedBytes = result.samples[5]!.bytes;
  expect(sharedBytes).toBe((128 + 128 * 128) * 4);
  const totalBytes = result.samples[4]!.bytes;
  expect(totalBytes - sharedBytes).toBeLessThan(4 * 320 * 240 * 4);
  expect(result.samples[7]!.bytes).toBe(0);
});

test("thunder starts once when a lightning strike appears", async ({ page }) => {
  const scene = await createScene(page);

  const result = await scene.evaluate(async ({ render, destroy }) => {
    const audioUrl = "/src/engine/audio.ts";
    const presetsUrl = "/src/game/background/sky-object/presets.ts";
    const { getAudioContext } = await import(audioUrl) as typeof AudioModule;
    const { stormSky } = await import(presetsUrl) as typeof PresetsModule;
    const context = getAudioContext();
    const createBufferSource = context.createBufferSource.bind(context);
    const originalRandom = Math.random;
    const selected: number[] = [];
    let starts = 0;
    let stops = 0;

    context.createBufferSource = () => {
      const source = createBufferSource();
      const start = source.start.bind(source);
      const stop = source.stop.bind(source);

      source.start = () => {
        selected.push(stormSky.sounds.thunder.findIndex(({ buffer }) => buffer === source.buffer));
        starts++;
        start();
      };

      source.stop = () => {
        stops++;
        stop();
      };

      return source;
    };

    Math.random = () => starts === 0 ? 0 : 0.999;

    try {
      render(1);
      const before = starts;

      render(1301);
      const strike = starts;

      render(1320);
      const nextFrame = starts;

      render(9000);
      return { before, strike, nextFrame, secondStrike: starts, interrupted: stops, selected };

    } finally {
      Math.random = originalRandom;
      context.createBufferSource = createBufferSource;
      destroy();
    }
  });

  expect(result).toEqual({ before: 0, strike: 1, nextFrame: 1, secondStrike: 2, interrupted: 0, selected: [0, 4] });
});

test("sky debug draws and inspects with the WebGL renderer", async ({ page }) => {
  await page.goto("/tests/fixture.html");

  const result = await page.evaluate(async (url) => {
    const { createWebGLSkyScene } = await import(url) as typeof fixture;
    const { sky, canvas, destroy } = await createWebGLSkyScene();
    const gl = canvas.canvas.getContext("webgl2")!;

    sky.game.camera.y = 80;

    const border = await new Promise<number[]>((resolve) => {
      requestAnimationFrame(() => {
        const pixel = new Uint8Array(4);
        gl.readPixels(1, canvas.height - 1, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
        resolve(Array.from(pixel));
      });
    });

    let rows: unknown[] = [];
    const original = console.table;
    console.table = (value) => { rows = value; };

    try {
      const rect = canvas.canvas.getBoundingClientRect();
      canvas.canvas.dispatchEvent(new MouseEvent("click", {
        clientX: rect.left + rect.width / 2,
        clientY: rect.top + rect.height / 2,
        ctrlKey: true
      }));

    } finally {
      console.table = original;
      destroy();
    }

    return { border, rows };
  }, fixtureUrl);

  expect(result.border.slice(0, 3)).toEqual([141, 124, 255]);
  expect(result.rows).toContainEqual(expect.objectContaining({ type: "SkyObject", part: null }));
});

const fixtureUrl = "/src/game/background/sky-object/tests/fixture.ts";

async function createScene(page: Page, preset: "storm" | "dusk" = "storm"): Promise<JSHandle<fixture.SkyScene>> {
  await page.goto("/tests/fixture.html");

  return page.evaluateHandle(async ({ url, preset }) => {
    const { createSkyScene } = await import(url) as typeof fixture;
    return createSkyScene(preset);
  }, { url: fixtureUrl, preset });
}
