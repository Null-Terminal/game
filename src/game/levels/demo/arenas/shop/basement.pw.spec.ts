import { expect, test } from "@playwright/test";

import type * as AudioModule from "#engine/audio";

import type { GameMenu } from "#game/menu";

test("the shop basement has working exits to the shop and directly to the street", async ({ page }) => {
  await page.goto("/game.html?run");
  const menu = page.locator("game-menu");

  await expect.poll(() => menu.evaluate((element: GameMenu) =>
    element.game?.hasWorld && element.game.status.playing
  ), { timeout: 15_000 }).toBe(true);

  async function useDoor(name: string) {
    await menu.evaluate((element: GameMenu, name) => {
      const { world, camera } = element.game!;
      const player = camera.target!;
      const objects = Object.values(world.objects.objects).flatMap(({ buffer, length }) => buffer.slice(0, length));
      const door = objects.find((object) => object.options.name === name);

      if (door == null) {
        throw new Error(`Door "${name}" was not loaded`);
      }

      player.teleport(door.x + (door.width - player.width) / 2, door.y);
    }, name);

    await expect.poll(() => menu.evaluate((element: GameMenu) => element.game!.camera.target!.stats.onGround)).toBe(true);
    await page.keyboard.press("KeyE");
  }

  const activeLocations = () => menu.evaluate((element: GameMenu) => {
    const { arenas } = element.game!.world;
    return ["street", "background", "shop", "basement"]
      .filter((name) => arenas.getByRef(arenas.refs[name]!)?.loaded);
  });

  const atBasementArrival = (name: string) => menu.evaluate((element: GameMenu, name) => {
    const { world, camera } = element.game!;
    const { arenas } = world;
    const player = camera.target!;
    const spawn = arenas.getByRef(arenas.refs[name]!)?.definition.arrivals?.["fromBasement"]?.spawn;
    return spawn != null && Math.abs(player.x + player.width / 2 - spawn.x) < 1 && Math.abs(player.y - spawn.y) < 1;
  }, name);

  const music = await page.evaluateHandle(async (audioUrl) => {
    const { getAudioContext, loadSoundBuffer } = await import(audioUrl) as typeof AudioModule;
    const buffer = await loadSoundBuffer("/sounds/music-abandoned-shop.mp3");
    const context = getAudioContext();
    const createSource = context.createBufferSource.bind(context);
    const playback = { starts: 0, stops: 0, volumes: [] as number[] };
    context.createBufferSource = () => {
      const source = createSource();
      const { start, stop } = source;

      source.start = (when, offset, duration) => {
        if (source.loop && source.buffer === buffer) {
          playback.starts++;
        }

        start.call(source, when, offset, duration);
      };

      source.stop = (when) => {
        if (source.loop && source.buffer === buffer) {
          playback.stops++;
        }

        stop.call(source, when);
      };

      return source;
    };

    const { linearRampToValueAtTime } = AudioParam.prototype;
    AudioParam.prototype.linearRampToValueAtTime = function (value, endTime) {
      if (value === 0.16 || value === 0.26) {
        playback.volumes.push(value);
      }

      return linearRampToValueAtTime.call(this, value, endTime);
    };

    return playback;
  }, "/src/engine/audio.ts");

  await useDoor("Дверь магазина");
  await expect.poll(activeLocations).toEqual(["shop"]);
  await expect.poll(() => music.evaluate(({ starts }) => starts)).toBe(1);
  await useDoor("Лестница в подвал");
  await expect.poll(activeLocations).toEqual(["basement"]);
  expect(await music.evaluate((playback) => playback)).toEqual({ starts: 1, stops: 0, volumes: [0.16] });
  const viewport = page.viewportSize()!;
  await page.setViewportSize({ width: 400, height: 300 });
  await expect.poll(() => menu.evaluate((element: GameMenu) => {
    const { camera, canvas } = element.game!;
    const player = camera.target!;
    const { left, right, bottom, top } = camera.options.bounds;
    const x = player.x - camera.x;
    const y = player.y - camera.y;
    return {
      size: [canvas.width, canvas.height],
      withinWidth: camera.x >= left! && camera.x + canvas.width <= right!,
      withinHeight: camera.y >= bottom! && camera.y + canvas.height <= top!,
      playerVisible: x >= 0 && y >= 0 && x + player.width <= canvas.width && y + player.height <= canvas.height
    };
  })).toEqual({ size: [400, 300], withinWidth: true, withinHeight: true, playerVisible: true });

  await page.setViewportSize(viewport);
  await expect.poll(() => menu.evaluate((element: GameMenu) => {
    const { camera, canvas } = element.game!;
    const { left, right, bottom, top } = camera.options.bounds;
    return [
      camera.x + canvas.width / 2 - (left! + right!) / 2,
      camera.y + canvas.height / 2 - (bottom! + top!) / 2
    ];
  })).toEqual([0, 0]);
  await useDoor("Выход из подвала в магазин");
  await expect.poll(activeLocations).toEqual(["shop"]);
  expect(await music.evaluate((playback) => playback)).toEqual({ starts: 1, stops: 0, volumes: [0.16, 0.26] });
  await expect.poll(() => atBasementArrival("shop")).toBe(true);
  await useDoor("Лестница в подвал");
  await expect.poll(activeLocations).toEqual(["basement"]);
  await useDoor("Выход из подвала на улицу");
  await expect.poll(activeLocations).toEqual(["street", "background"]);
  expect(await music.evaluate((playback) => playback)).toEqual({ starts: 1, stops: 1, volumes: [0.16, 0.26, 0.16] });
  await expect.poll(() => atBasementArrival("street")).toBe(true);
  expect(await menu.evaluate((element: GameMenu) => {
    const { camera, world } = element.game!;
    const objects = Object.values(world.objects.objects).flatMap(({ buffer, length }) => buffer.slice(0, length));
    const facade = objects.find((object) => object.options.name === "Магазин у дороги")!;
    return camera.target!.x + camera.target!.width < facade.x;
  })).toBe(true);
  expect(await menu.evaluate((element: GameMenu) => element.game!.camera.options.bounds)).toEqual({ bottom: 0 });
});
