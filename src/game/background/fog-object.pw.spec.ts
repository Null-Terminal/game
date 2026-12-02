import { expect, test, type JSHandle, type Page } from "@playwright/test";

import type * as fixture from "#game/background/fog-object/tests/fixture";

test("fog inspection follows the parallax band, including camera movement", async ({ page }) => {
  const scene = await createScene(page);

  const result = await scene.evaluate(({ fog, canvas, render, destroy }) => {
    fog.game.camera.y = 100;

    const ctx = canvas.canvas.getContext("2d")!;
    const originalStroke = ctx.strokeRect;
    const originalTable = console.table;
    const bounds: number[][] = [];
    let rows: unknown[] = [];

    ctx.strokeRect = function (x, y, width, height) {
      bounds.push([x, y, width, height]);
      return originalStroke.call(this, x, y, width, height);
    };
    console.table = (value) => { rows = value; };

    try {
      render(16);

      const rect = canvas.canvas.getBoundingClientRect();
      canvas.canvas.dispatchEvent(new MouseEvent("click", {
        clientX: rect.left + rect.width / 2,
        clientY: rect.top + rect.height * 0.5
      }));

    } finally {
      ctx.strokeRect = originalStroke;
      console.table = originalTable;
      destroy();
    }

    return { bounds, rows };
  });

  expect(result.bounds).toEqual([[0, 75, 320, 110]]);
  expect(result.rows).toMatchObject([{ type: "FogObject", screenBounds: "0, 75, 320, 185" }]);
});

test("fog skips drawing when its texture is vertically outside the viewport", async ({ page }) => {
  const scene = await createScene(page);
  const result = await scene.evaluate(({ fog, canvas, render, destroy }) => {
    const ctx = canvas.canvas.getContext("2d")!;
    const original = ctx.drawImage;
    let draws = 0;
    ctx.drawImage = new Proxy(original, {
      apply(target, self, args) {
        draws++;
        return Reflect.apply(target, self, args);
      }
    });

    try {
      fog.game.camera.y = -2000;
      render(16);
      const above = draws;

      fog.game.camera.y = 2000;
      render(32);
      const below = draws;

      fog.game.camera.y = 0;
      render(48);
      return { above, below, visible: draws };
    } finally {
      ctx.drawImage = original;
      destroy();
    }
  });

  expect(result.above).toBe(0);
  expect(result.below).toBe(0);
  expect(result.visible).toBeGreaterThan(0);
});

test("dynamic effects setting hides fog", async ({ page }) => {
  const scene = await createScene(page);

  const result = await scene.evaluate(({ fog, render, destroy }) => {
    render(16);
    const visible = fog.render.visibleBounds != null;

    fog.game.settings.set("dynamicEffects", false);
    render(32);
    const hidden = fog.render.visibleBounds == null;

    destroy();
    return { visible, hidden };
  });

  expect(result).toEqual({ visible: true, hidden: true });
});

const fixtureUrl = "/src/game/background/fog-object/tests/fixture.ts";

async function createScene(page: Page): Promise<JSHandle<fixture.FogScene>> {
  await page.goto("/tests/fixture.html");

  return page.evaluateHandle(async (url) => {
    const { createFogScene } = await import(url) as typeof fixture;
    return createFogScene();
  }, fixtureUrl);
}
