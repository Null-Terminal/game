import { expect, test } from "@playwright/test";

import type * as gameStorage from "#engine/storage";

import type * as sceneryModule from "#game/background/scenery-flow-object";
import type { GameMenu } from "#game/menu";
import type * as interactionFixture from "#game/tests/fixture";
import type * as projectSettings from "#game/settings";

test("game starts with settings restored from IndexedDB", async ({ page }) => {
  await page.goto("/tests/fixture.html");

  await page.evaluate(async () => {
    const modulePath = "/src/engine/storage.ts";
    const { createGameStorage } = await import(modulePath);
    const storage = createGameStorage();

    await storage.put("settings", "game", {
      audio: { master: 0.7, effects: 0.4, music: 0.2 },
      dynamicEffects: false,
      controls: { keyboard: { jetpack: "KeyW" } },
      sleep: { distanceScreens: 4 }
    });
  });

  await page.goto("/game.html");

  await expect(page.locator("#loading")).toBeHidden();
  await page.locator("game-menu").locator("#settings").click();
  await expect(page.locator("game-settings-panel").locator("#dynamic-effects")).not.toBeChecked();
  await expect(page.locator("game-settings-panel").locator('[data-keyboard-control="jetpack"]')).toHaveText("KeyW");
});

test("player controls follow changed bindings", async ({ page }) => {
  await page.goto("/tests/fixture.html");

  const fixtureUrl = "/src/game/tests/fixture.ts";
  const scene = await page.evaluateHandle(async (url) => {
    const { createInteractionScene } = await import(url) as typeof interactionFixture;
    return createInteractionScene();
  }, fixtureUrl);

  const result = await scene.evaluate(async ({ player, destroy }) => {
    const settingsPath = "/src/game/settings.ts";
    const { defaultProjectSettings } = await import(settingsPath) as typeof projectSettings;
    const controls = structuredClone(defaultProjectSettings.controls);
    controls.keyboard.jetpack = "KeyW";
    player.game.settings.set("controls", controls);

    window.dispatchEvent(new KeyboardEvent("keydown", { code: "ArrowUp" }));
    const oldKey = player.actions.has("jetpack");

    window.dispatchEvent(new KeyboardEvent("keydown", { code: "KeyW" }));
    const newKey = player.actions.has("jetpack");

    player.game.settings.set("controls", {
      ...controls,
      keyboard: { ...controls.keyboard, jetpack: "KeyQ" }
    });
    window.dispatchEvent(new KeyboardEvent("keyup", { code: "KeyW" }));
    const released = player.actions.has("jetpack");

    window.dispatchEvent(new KeyboardEvent("keydown", { code: "KeyQ" }));
    const rebound = player.actions.has("jetpack");

    destroy();
    return { oldKey, newKey, released, rebound };
  });

  expect(result).toEqual({ oldKey: false, newKey: true, released: false, rebound: true });
});

test("background density changes the loaded scenery and is saved", async ({ page }) => {
  const gap = () => page.evaluate(async () => {
    const url = "/src/game/background/scenery-flow-object.ts";
    const { SceneryFlowObject } = await import(url) as typeof sceneryModule;
    const menu = document.querySelector<GameMenu>("game-menu")!;
    const object = menu.game?.world.objects.get(SceneryFlowObject.kind, 0);
    return object instanceof SceneryFlowObject ? object.options.gap : null;
  });

  const menu = page.locator("game-menu");
  const density = page.locator("game-settings-panel").locator("#background-density");
  await page.goto("/game.html");
  await expect(page.locator("#loading")).toBeHidden();
  await menu.locator("#start").click();
  await expect(menu).toBeHidden({ timeout: 15_000 });
  await expect.poll(gap).toEqual([300, 700]);

  await page.keyboard.press("Escape");
  await menu.locator("#settings").click();
  await expect(density).toHaveValue("1");
  await density.fill("0.5");
  await expect.poll(gap).toEqual([600, 1400]);
  await density.fill("0.25");
  await expect.poll(gap).toEqual([1200, 2800]);
  await expect(page.locator("#background-density-value")).toHaveText("25%");

  await expect.poll(() => page.evaluate(async () => {
    const path = "/src/engine/storage.ts";
    const { createGameStorage } = await import(path) as typeof gameStorage;
    const storage = createGameStorage();

    try {
      const saved = await storage.get<{ backgroundDensity?: number }>("settings", "game");
      return saved?.backgroundDensity;
    } finally {
      storage.destroy();
    }
  })).toBe(0.25);

  await page.reload();
  await expect(page.locator("#loading")).toBeHidden();
  await menu.locator("#settings").click();
  await expect(density).toHaveValue("0.25");
});

test("the selected renderer is saved and applied after reloading the page", async ({ page }) => {
  const savedRenderer = () => page.evaluate(async () => {
    const modulePath = "/src/engine/storage.ts";
    const { createGameStorage } = await import(modulePath) as typeof gameStorage;
    const storage = createGameStorage();

    try {
      const saved = await storage.get<{ renderer?: string }>("settings", "game");
      return saved?.renderer;
    } finally {
      storage.destroy();
    }
  });

  await page.goto("/game.html");
  await expect(page.locator("#loading")).toBeHidden();
  await page.locator("game-menu").locator("#settings").click();

  const panel = page.locator("game-settings-panel");
  const renderer = panel.getByRole("combobox", { name: "Рендерер" });
  const dialog = panel.getByRole("dialog", { name: "Перезапуск игры" });
  const canvas = page.locator("#game");

  await expect(renderer).toHaveValue("webgl");
  await renderer.selectOption("2d");
  await expect(dialog).toBeVisible();
  await dialog.getByRole("button", { name: "Позже" }).click();
  await expect(dialog).toBeHidden();
  await expect(renderer).toHaveValue("2d");
  expect(await canvas.evaluate((element: HTMLCanvasElement) => element.getContext("webgl2") != null)).toBe(true);

  await renderer.selectOption("webgl");
  await expect(dialog).toBeHidden();
  await renderer.selectOption("2d");
  await expect(dialog).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(renderer).toBeVisible();
  await expect.poll(savedRenderer).toBe("2d");

  await page.reload();
  await expect(page.locator("#loading")).toBeHidden();
  expect(await canvas.evaluate((element: HTMLCanvasElement) => element.getContext("2d") != null)).toBe(true);

  await page.locator("game-menu").locator("#settings").click();
  await expect(renderer).toHaveValue("2d");
  await renderer.selectOption("webgl");
  await expect(dialog).toBeVisible();

  await Promise.all([
    page.waitForEvent("domcontentloaded"),
    dialog.getByRole("button", { name: "Перезапустить" }).click()
  ]);

  await expect(page.locator("#loading")).toBeHidden();
  expect(await canvas.evaluate((element: HTMLCanvasElement) => element.getContext("webgl2") != null)).toBe(true);
});
