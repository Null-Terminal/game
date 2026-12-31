import { expect, test } from "@playwright/test";

import type { SpriteDescriptor } from "#lib/animation-definition";

import type * as fixture from "#sprite-editor/tests/fixture";

test("re-export keeps anchors with their frame and accounts for crop offsets", async ({ page }) => {
  await page.goto("/sprite-editor.html");

  const animation = {
    sprites: [
      {
        x: 2, y: 3, width: 12, height: 12, duration: 80, spriteId: "attached",
        anchors: {
          hand: { x: 5, y: 6 },
          door: { x: 3, y: 1, width: 6, height: 8 }
        }
      },
      { x: 0, y: 0, width: 8, height: 8, duration: 80, spriteId: "plain" }
    ]
  };

  const scene = await page.evaluateHandle(async ([url, animation]) => {
    const { getEditorScene } = await import(url) as typeof fixture;
    const scene = getEditorScene();
    const files = new DataTransfer();
    const png = atob(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aFigAAAAASUVORK5CYII="
    );

    const image = Uint8Array.from(png, (byte) => byte.charCodeAt(0));
    files.items.add(new File([image], "test.png", { type: "image/png" }));
    files.items.add(new File([JSON.stringify(animation)], "test.animation.json", { type: "application/json" }));
    scene.input("sprite").files = files.files;
    return scene;
  }, ["/src/sprite-editor/tests/fixture.ts", animation] as const);

  await page.locator('[data-action="addToGrid"]').click();

  const first = page.locator("sprite-item").first();
  await expect(first.locator("#x")).toHaveValue("-2");
  await first.locator("#x").fill("-4");
  await first.locator("#x").press("Tab");
  await first.locator('[data-action="moveRight"]').click();

  const sprites = await scene.evaluate(({ form }) => {
    const links: HTMLAnchorElement[] = [];
    const { click } = HTMLAnchorElement.prototype;

    try {
      HTMLAnchorElement.prototype.click = function () { links.push(this); };
      form.querySelector<HTMLButtonElement>('[data-action="renderGrid"]')!.click();
    } finally {
      HTMLAnchorElement.prototype.click = click;
    }

    const exported = links.find((link) => link.download.endsWith(".animation.json"))!;
    const json = decodeURIComponent(exported.href.split(",", 2)[1]!);
    return (JSON.parse(json) as { sprites: SpriteDescriptor[] }).sprites;
  });

  expect(sprites).toMatchObject([
    { spriteId: "plain" },
    {
      spriteId: "attached",
      anchors: {
        hand: { x: 3, y: 6 },
        door: { x: 1, y: 1, width: 6, height: 8 }
      }
    }
  ]);
  expect(sprites[0]).not.toHaveProperty("anchors");
});
