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

const workerLimitCases = [
  { cores: 7, query: "", expected: 1 },
  { cores: 8, query: "", expected: 4 },
  { cores: 8, query: "?spriteWorkers=1", expected: 1 },
  { cores: 6, query: "?spriteWorkers=2", expected: 2 },
  { cores: 7, query: "?spriteWorkers=5", expected: 1 }
];

for (const { cores, query, expected } of workerLimitCases) {
  test(`uses ${expected} sprite workers with ${cores} logical cores and ${query || "no query override"}`, async ({ page }) => {
    await page.addInitScript((cores) => {
      Object.defineProperty(navigator, "hardwareConcurrency", { value: cores });
    }, cores);

    await page.goto(`/tests/fixture.html${query}`);

    await page.evaluate(async (url) => {
      const fixture = await import(url);
      await Promise.all(Array.from({ length: 8 }, () => fixture.loadSpritePixels()));
    }, fixtureUrl);

    expect(page.workers()).toHaveLength(expected);
  });
}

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
