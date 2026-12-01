import { expect, test } from "@playwright/test";

const fixtureUrl = "/src/engine/animation/tests/load-sprite.ts";

test("loads and bakes a sprite in a worker", async ({ page }) => {
  await page.goto("/tests/fixture.html");

  const workers: string[] = [];
  page.on("worker", (worker) => workers.push(worker.url()));

  const pixels = await page.evaluate(async (url) => {
    const fixture = await import(url);
    return fixture.loadSpritePixels();
  }, fixtureUrl);

  expect(pixels).toEqual({ red: [255, 0, 0, 255], background: [0, 0, 0, 0] });
  expect(workers).toHaveLength(1);
});

test("caps concurrent sprite loaders with the spriteWorkers query parameter", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "hardwareConcurrency", { value: 8 });
  });

  for (const [query, expected] of [["", 4], ["?spriteWorkers=1", 1], ["?spriteWorkers=2", 2], ["?spriteWorkers=5", 4]] as const) {
    await page.goto(`/tests/fixture.html${query}`);

    await page.evaluate(async (url) => {
      const fixture = await import(url);
      await Promise.all(Array.from({ length: 8 }, () => fixture.loadSpritePixels()));
    }, fixtureUrl);

    expect(page.workers(), query).toHaveLength(expected);
  }
});

test("keeps source pixels when no background removal is requested", async ({ page }) => {
  await page.goto("/tests/fixture.html");

  const pixels = await page.evaluate(async (url) => {
    const fixture = await import(url);
    return fixture.loadSpritePixels(false);
  }, fixtureUrl);

  expect(pixels).toEqual({ red: [255, 0, 0, 255], background: [0, 255, 0, 255] });
});

test("uses the same baking path when workers are unavailable", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, "Worker", { configurable: true, value: undefined });
  });

  await page.goto("/tests/fixture.html");

  const pixels = await page.evaluate(async (url) => {
    const fixture = await import(url);
    return fixture.loadSpritePixels();
  }, fixtureUrl);

  expect(pixels).toEqual({ red: [255, 0, 0, 255], background: [0, 0, 0, 0] });
});

test("keeps a transferred bitmap usable after its worker retires", async ({ page }) => {
  await page.goto("/tests/fixture.html");

  const result = await page.evaluate(async (url) => {
    const fixture = await import(url);
    return fixture.useTransferredBitmapAfterRetirement();
  }, fixtureUrl);

  expect(result).toEqual({ terminated: 1, pixel: [255, 0, 0, 255], webglPixel: [255, 0, 0, 255] });
});

test("keeps a loaded game sprite usable while its worker stays alive", async ({ page }) => {
  await page.goto("/tests/fixture.html");

  const result = await page.evaluate(async (url) => {
    const fixture = await import(url);
    return fixture.useRealSpriteWithPersistentWorker();
  }, fixtureUrl);

  expect(result.before).toBeGreaterThan(0);
  expect(result.after).toBe(result.before);
  expect(page.workers()).toHaveLength(1);
});
