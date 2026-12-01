import { expect, test } from "@playwright/test";

const fixtureUrl = "/src/lib/worker-pool/tests/fixture.ts";
const idleFixtureUrl = "/src/lib/worker-pool/tests/idle-fixture.ts";

test("reuses an idle worker and creates another for concurrent tasks", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "hardwareConcurrency", { value: 3 });
  });

  await page.goto("/tests/fixture.html");

  const result = await page.evaluate(async (url) => {
    const fixture = await import(url);
    return fixture.reuseWorker();
  }, fixtureUrl);

  expect(result).toEqual({ created: 2, values: [1, 2, 3, 4] });
});

test("replaces an idle worker when a different class needs the only slot", async ({ page }) => {
  await page.goto("/tests/fixture.html");

  const result = await page.evaluate(async (url) => {
    const fixture = await import(url);
    return fixture.reuseByClass();
  }, fixtureUrl);

  expect(result).toEqual({ firstCreated: 2, secondCreated: 1, values: [1, 2, 3] });
});

test("transfers buffers and reuses a worker after a rejected task", async ({ page }) => {
  await page.goto("/tests/fixture.html");

  const result = await page.evaluate(async (url) => {
    const fixture = await import(url);
    return fixture.transferAndRecover();
  }, fixtureUrl);

  expect(result).toEqual({ size: 16, detachedSize: 0, error: "Requested failure", afterFailure: 7 });
});

test("reserves one logical core for the main thread while keeping at least one worker", async ({ page }) => {
  await page.goto("/tests/fixture.html");

  const results = await page.evaluate(async (url) => {
    const fixture = await import(url);
    const singleCore = await fixture.limitByHardwareConcurrency(1);
    const twoCores = await fixture.limitByHardwareConcurrency(2);
    const threeCores = await fixture.limitByHardwareConcurrency(3);
    const unknownCores = await fixture.limitByHardwareConcurrency(0);
    return { singleCore, twoCores, threeCores, unknownCores };
  }, fixtureUrl);

  expect(results).toEqual({
    singleCore: { created: 1, values: [1, 2, 3] },
    twoCores: { created: 1, values: [1, 2, 3] },
    threeCores: { created: 2, values: [1, 2, 3] },
    unknownCores: { created: 3, values: [1, 2, 3] }
  });
});

test("retires an idle worker and creates a new one for a later task", async ({ page }) => {
  await page.goto("/tests/fixture.html");

  const result = await page.evaluate(async (url) => {
    const fixture = await import(url);
    return fixture.retireIdleWorker();
  }, idleFixtureUrl);

  expect(result).toEqual({
    values: [1, 2, 3],
    reusedBeforeTimeout: true,
    retiredAfterTimeout: true,
    created: 2
  });
});

test("keeps an idle worker when its pool has no timeout", async ({ page }) => {
  await page.goto("/tests/fixture.html");

  const result = await page.evaluate(async (url) => {
    const fixture = await import(url);
    return fixture.keepIdleWorkerWithoutTimeout();
  }, idleFixtureUrl);

  expect(result).toEqual({
    values: [1, 2],
    aliveWhileIdle: true,
    created: 1,
    terminated: 1
  });
});

test("keeps a busy worker alive and retires it after its queue finishes", async ({ page }) => {
  await page.goto("/tests/fixture.html");

  const result = await page.evaluate(async (url) => {
    const fixture = await import(url);
    return fixture.keepBusyWorker();
  }, idleFixtureUrl);

  expect(result).toEqual({
    values: [1, 2],
    aliveWhileBusy: true,
    reusedForQueuedJob: true,
    retiredAfterQueue: true
  });
});
