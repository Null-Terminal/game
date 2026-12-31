import { expect, test } from "@playwright/test";

import type * as AmbientLoopModule from "#game/audio/load-ambient-loop";
import type * as SkyModule from "#game/background/sky-object";
import type { PersonObject } from "#game/characters/person-object";
import type * as SewerConfigModule from "#game/levels/demo/arenas/sewer/config";
import type { GameMenu } from "#game/menu";
import type * as AsphaltModule from "#game/sprites/terrain/asphalt";
import type * as ManholeModule from "#game/sprites/terrain/manhole-descent";

test("the hatch plays the descent before switching arenas and the ladder returns to the street", async ({ page }) => {
  test.setTimeout(60_000);
  await page.goto("/game.html?run");
  const menu = page.locator("game-menu");
  await expect.poll(() => menu.evaluate((element: GameMenu) =>
    element.game?.hasWorld && element.game.status.playing
  ), { timeout: 15_000 }).toBe(true);

  const scene = await menu.evaluateHandle(async (element: GameMenu, configUrl) => {
    const { sewerConfig } = await import(configUrl) as typeof SewerConfigModule;
    const game = element.game!;
    const player = game.camera.target as PersonObject;
    const { world } = game;
    const { arenas } = world;
    return { game, player, world, arenas, sewerConfig };
  }, "/src/game/levels/demo/arenas/sewer/config.ts");

  const loaded = () => scene.evaluate(({ arenas }) => ({
    street: arenas.getByRef(arenas.refs["street"]!)?.loaded === true,
    sewer: arenas.getByRef(arenas.refs["sewer"]!)?.loaded === true
  }));

  expect(await loaded()).toEqual({ street: true, sewer: false });
  const { surfaceY, floorY, screens, hasHatch, hasLadder, walkedAcrossAt, landedAt } = await scene.evaluate(({
    game, player, world, arenas, sewerConfig
  }) => {
    const { hatch, tunnel } = sewerConfig;
    const street = arenas.getByRef(arenas.refs["street"]!);
    const names = Object.values(world.objects.objects).flatMap(({ buffer, length }) =>
      buffer.slice(0, length).filter((object) => object.arena === street).map((object) => object.options.name)
    );

    player.teleport(hatch.left - player.width - 6, hatch.surfaceY);
    player.move(hatch.right - hatch.left + player.width + 14, -5);
    const walkedAcrossAt = player.y;

    player.teleport((hatch.left + hatch.right - player.width) / 2, hatch.surfaceY + 10);
    player.move(0, -30);
    const landedAt = player.y;

    // В одном пикселе за границей взаимодействия спрайты всё ещё пересекаются
    player.teleport(hatch.centerX - 41 - player.width / 2, hatch.surfaceY);
    return {
      surfaceY: hatch.surfaceY,
      floorY: tunnel.floorY,
      screens: (tunnel.right - tunnel.left) / game.canvas.width,
      hasHatch: names.includes("Канализационный люк"),
      hasLadder: names.includes("Канализационная лестница"),
      walkedAcrossAt,
      landedAt
    };
  });

  expect(hasHatch).toBe(true);
  expect(hasLadder).toBe(false);
  expect(walkedAcrossAt).toBeCloseTo(surfaceY, 2);
  expect(landedAt).toBeCloseTo(surfaceY, 2);
  expect(screens).toBeGreaterThan(3);
  expect(await loaded()).toEqual({ street: true, sewer: false });

  const pose = () => scene.evaluate(({ player }) => ({
    attached: player.motion.kinematic,
    idle: player.animation.nowPlaying === player.animations.ladderIdle,
    climbing: player.animation.nowPlaying === player.animations.climbLadder
  }));

  const y = () => scene.evaluate(({ player }) => player.y);
  const turning = () => scene.evaluate(({ player }) => player.animation.nowPlaying === player.animations.turnBack);

  const grounded = () => scene.evaluate(({ player }) => player.stats.onGround);
  await expect.poll(grounded).toBe(true);
  await page.keyboard.press("KeyE");
  await page.evaluate(() => new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
  expect(await scene.evaluate(({ player }) => player.status.suspended)).toBe(false);

  await scene.evaluate(({ player, sewerConfig }) => {
    const { centerX, surfaceY } = sewerConfig.hatch;
    player.teleport(centerX - 40 - player.width / 2, surfaceY);
  });
  await expect.poll(grounded).toBe(true);

  const playingHatch = (name: string) => scene.evaluate(({ arenas, player }, clip) => {
    const street = arenas.getByRef(arenas.refs["street"]!)!;
    const hatch = street.getObjectByKey("manhole")!;
    return player.status.suspended && player.status.hidden && hatch.animation.nowPlaying?.name === clip;
  }, name);

  await page.keyboard.press("KeyE");
  await expect.poll(() => playingHatch("descent")).toBe(true);
  await scene.evaluate(({ arenas }) => {
    const street = arenas.getByRef(arenas.refs["street"]!)!;
    street.getObjectByKey("manhole")!.animation.stop();
  });
  await expect.poll(() => scene.evaluate(({ arenas, player }) => {
    const street = arenas.getByRef(arenas.refs["street"]!)!;
    const hatch = street.getObjectByKey("manhole")!;
    return !player.status.hidden && !player.status.suspended && player.stats.onGround && hatch.animation.nowPlaying === hatch.options.show;
  })).toBe(true);
  expect(await loaded()).toEqual({ street: true, sewer: false });

  const audio = await scene.evaluateHandle(async ({ world, arenas, sewerConfig }, { skyUrl, loopUrl, asphaltUrl, manholeUrl }) => {
    const { asphalt } = await import(asphaltUrl) as typeof AsphaltModule;
    const { SkyObject, duskSky } = await import(skyUrl) as typeof SkyModule;
    const { loadAmbientLoop } = await import(loopUrl) as typeof AmbientLoopModule;
    const street = arenas.getByRef(arenas.refs["street"]!)!;
    const { closedManhole, descent, ascent } = await import(manholeUrl) as typeof ManholeModule;
    const owner = street.getObjectByKey("manhole")!;
    const rim = closedManhole.anchor("rim").positionFrom(owner);
    const { hatch } = sewerConfig;

    if (rim.x !== hatch.centerX || Math.abs(rim.y - hatch.surfaceY - 10) > 0.001) {
      throw new Error("Hatch rim must align with the shaft and street surface");
    }

    if (descent.maxWidth !== closedManhole.maxWidth || ascent.maxWidth !== closedManhole.maxWidth) {
      throw new Error("Hatch width must stay constant throughout the transition");
    }

    const { scrape } = descent.sounds;
    if (descent.image !== ascent.image || descent.sounds !== ascent.sounds) {
      throw new Error("Hatch clips must share their image and sound bank");
    }

    const city = await loadAmbientLoop(street.definition.music!.url);
    const sewer = await loadAmbientLoop(sewerConfig.music.url, { effects: sewerConfig.music.effects });
    const sky = Object.values(world.objects.objects).flatMap(({ buffer, length }) => buffer.slice(0, length))
      .find((object) => object instanceof SkyObject)!;

    const thunder = duskSky.sounds.thunder[0]!;

    const state = { thunder: false, cityStopped: false, cityResumed: false, sewer: false, steps: false, landings: 0, scrapes: 0 };
    const { prototype } = AudioBufferSourceNode;
    const { start, stop } = prototype;

    prototype.start = function (...args) {
      if (this.buffer === scrape.buffer) {
        state.scrapes++;
      } else if (this.buffer === thunder.buffer) {
        state.thunder = true;
      } else if (this.buffer === city.buffer && state.cityStopped) {
        state.cityResumed = true;
      } else if (this.buffer === sewer.buffer) {
        state.sewer = this.loop;
      } else if (this.buffer === asphalt.sounds.footstep.buffer) {
        state.steps = true;
      } else if (this.buffer === asphalt.sounds.landing.buffer) {
        state.landings++;
      }

      start.apply(this, args);
    };
    prototype.stop = function (...args) {
      if (this.buffer === thunder.buffer) {
        state.thunder = false;
      } else if (this.buffer === city.buffer) {
        state.cityStopped = true;
      } else if (this.buffer === sewer.buffer) {
        state.sewer = false;
      } else if (this.buffer === asphalt.sounds.footstep.buffer) {
        state.steps = false;
      }

      stop.apply(this, args);
    };

    sky.sound.play({ ...thunder });
    return state;
  }, {
    skyUrl: "/src/game/background/sky-object.ts",
    loopUrl: "/src/game/audio/load-ambient-loop.ts",
    manholeUrl: "/src/game/sprites/terrain/manhole-descent.ts",
    asphaltUrl: "/src/game/sprites/terrain/asphalt.ts"
  });

  expect(await audio.evaluate(({ thunder }) => thunder)).toBe(true);
  await page.keyboard.press("KeyE");
  await expect.poll(() => playingHatch("descent")).toBe(true);
  expect(await loaded()).toEqual({ street: true, sewer: false });
  await expect.poll(pose).toEqual({ attached: true, idle: true, climbing: false });
  expect(await loaded()).toEqual({ street: false, sewer: true });
  expect(await scene.evaluate(({ player }) => player.status.hidden)).toBe(false);
  await expect.poll(() => audio.jsonValue()).toMatchObject({
    thunder: false, cityStopped: true, cityResumed: false, sewer: true, steps: false, scrapes: 1
  });
  expect(await scene.evaluate(({ arenas }) => arenas.getByRef(arenas.refs["background"]!)?.loaded)).toBe(false);
  expect(await scene.evaluate(({ player }) => player.status.suspended)).toBe(false);
  const cutaway = await scene.evaluate(({ game, world, arenas }) => {
    const sewer = arenas.getByRef(arenas.refs["sewer"]!);
    const objects = Object.values(world.objects.objects).flatMap(({ buffer, length }) =>
      buffer.slice(0, length)
    ).filter((object) => object.arena === sewer);

    return {
      hasLadder: objects.some((object) => object.options.name === "Канализационная лестница"),
      cameraTop: game.camera.y + game.canvas.height,
      soilTop: objects.find((object) => object.options.name === "Разрез грунта")?.bbox?.[3]
    };
  });

  expect(cutaway).toEqual({ hasLadder: true, cameraTop: surfaceY, soilTop: surfaceY });
  await page.keyboard.down("ArrowDown");
  await expect.poll(() => pose().then(({ climbing }) => climbing)).toBe(true);
  await expect.poll(y).toBeLessThan(surfaceY - 180);
  await page.keyboard.up("ArrowDown");
  await expect.poll(pose).toEqual({ attached: true, idle: true, climbing: false });
  const stoppedY = await y();
  await expect.poll(y).toBeCloseTo(stoppedY, 2);

  await page.keyboard.down("ArrowDown");
  await expect.poll(() => scene.evaluate(({ player }) => player.animation.nowPlaying === player.animations.turnSideways),
    { timeout: 12_000, intervals: [30] }).toBe(true);
  await expect.poll(y, { timeout: 12_000 }).toBeCloseTo(floorY, 1);
  await expect.poll(grounded).toBe(true);
  expect((await pose()).attached).toBe(false);
  expect(await scene.evaluate(({ player }) => player.actions.has("sneak"))).toBe(false);
  await page.keyboard.up("ArrowDown");
  await expect.poll(y).toBeCloseTo(floorY, 1);
  await expect.poll(() => scene.evaluate(({ game }) => game.camera.y)).toBeLessThan(0);
  await expect.poll(loaded).toEqual({ street: false, sewer: true });

  const { leftWall, rightWall, ...tunnelCutaway } = await scene.evaluate(({ world, arenas, sewerConfig }) => {
    const sewer = arenas.getByRef(arenas.refs["sewer"]!);
    const objects = Object.values(world.objects.objects).flatMap(({ buffer, length }) =>
      buffer.slice(0, length)
    ).filter((object) => object.arena === sewer);

    const { hatch, tunnel } = sewerConfig;
    const pipe = objects.find((object) => object.options.name === "Канализационная труба")?.bbox;
    const channel = objects.find((object) => object.options.name === "Зелёный сток под настилом")?.bbox;

    return {
      leftWall: objects.find((object) => object.options.name === "Левая стенка со сливной решёткой")?.bbox?.[2],
      rightWall: objects.find((object) => object.options.name === "Правая стенка со сливной решёткой")?.bbox?.[0],
      pipeUnderLadder: pipe != null && pipe[0] < hatch.left && pipe[2] > hatch.right && pipe[1] < tunnel.floorY,
      floorBelowWalkway: tunnel.floorY < tunnel.walkwayY,
      channelBelowWalkway: channel != null && channel[3] < tunnel.floorY
    };
  });

  expect(tunnelCutaway).toEqual({ pipeUnderLadder: true, floorBelowWalkway: true, channelBelowWalkway: true });

  expect(leftWall).toBeDefined();
  await page.keyboard.down("ArrowLeft");
  await expect.poll(() => scene.evaluate(({ player }) => player.x)).toBeCloseTo(leftWall!, 1);
  await page.keyboard.up("ArrowLeft");

  expect(rightWall).toBeDefined();
  await scene.evaluate(({ player, sewerConfig }) => {
    const { right, floorY } = sewerConfig.tunnel;
    player.teleport(right - 280, floorY);
  });
  await expect.poll(grounded).toBe(true);
  await page.keyboard.down("ArrowRight");
  await expect.poll(() => audio.evaluate(({ steps }) => steps), { intervals: [16] }).toBe(true);
  await expect.poll(() => scene.evaluate(({ player }) => player.x + player.width)).toBeCloseTo(rightWall!, 1);
  await page.keyboard.up("ArrowRight");
  await page.keyboard.down("ArrowUp");
  await expect.poll(() => scene.evaluate(({ player }) => player.stats.usingJetpack)).toBe(true);
  await page.keyboard.up("ArrowUp");
  await expect.poll(grounded).toBe(true);

  await scene.evaluate(({ game, player, sewerConfig }) => {
    const { hatch, tunnel } = sewerConfig;
    player.teleport(hatch.right + 140, tunnel.floorY);
    game.camera.x = (hatch.left + hatch.right - game.canvas.width) / 2;
    game.sleep.wakeNearby();
  });
  await expect.poll(grounded).toBe(true);
  await page.keyboard.down("ArrowLeft");
  await expect.poll(() => scene.evaluate(({ player, sewerConfig }) =>
    player.x - sewerConfig.hatch.right
  ), { intervals: [16] }).toBeLessThan(0);
  await page.keyboard.up("ArrowLeft");

  for (const key of ["Space", "KeyE"]) {
    const { fuel, hp, fallSafe } = await scene.evaluate(({ player: { stats } }) => ({
      fuel: stats.fuel,
      hp: stats.hp,
      fallSafe: stats.fallSafe
    }));

    await page.keyboard.down("ArrowUp");
    await expect.poll(turning, { intervals: [16] }).toBe(true);
    await expect.poll(() => pose().then(({ climbing }) => climbing)).toBe(true);
    await expect.poll(y, { intervals: [30] }).toBeGreaterThan(floorY + fallSafe + 50);
    expect(await audio.evaluate(({ steps }) => steps)).toBe(false);
    const beforeJump = await audio.evaluate(({ landings }) => landings);
    expect(await scene.evaluate(({ player }) => player.stats.fuel)).toBe(fuel);
    await page.keyboard.press(key);
    await expect.poll(() => scene.evaluate(({ player }) =>
      player.motion.solid && player.stats.vy < -50 && player.animation.nowPlaying === player.animations.fall
    ), { intervals: [16] }).toBe(true);
    await expect.poll(grounded).toBe(true);
    expect(await scene.evaluate(({ player }) => player.stats.hp)).toBeLessThan(hp);
    await expect.poll(() => audio.evaluate(({ landings }) => landings)).toBeGreaterThan(beforeJump);
    expect(await scene.evaluate(({ player }) => player.stats.usingJetpack)).toBe(false);
    await page.keyboard.up("ArrowUp");
  }

  await page.keyboard.press("KeyE");
  await expect.poll(turning, { intervals: [16] }).toBe(true);
  await expect.poll(() => pose().then(({ idle }) => idle)).toBe(true);
  const exit = await scene.evaluateHandle(({ player }) => {
    const position = { x: NaN, y: NaN };
    player.status.events.suspendChange.once(() => {
      position.x = player.x + player.width / 2;
      position.y = player.y;
    });
    return position;
  });

  await page.keyboard.down("ArrowUp");
  await expect.poll(() => pose().then(({ attached }) => attached), { timeout: 12_000 }).toBe(false);
  await expect.poll(loaded).toEqual({ street: true, sewer: false });
  const atExit = await exit.jsonValue();
  expect(atExit.x).toBeCloseTo(await scene.evaluate(({ sewerConfig }) => {
    const { left, right } = sewerConfig.hatch;
    return (left + right) / 2;
  }), 1);
  expect(atExit.y).toBeCloseTo(surfaceY, 1);
  expect(await scene.evaluate(({ game }) => game.camera.options.bounds)).toEqual({ bottom: 0 });
  expect(await playingHatch("ascent")).toBe(true);
  await expect.poll(() => scene.evaluate(({ player }) => player.status.suspended)).toBe(false);
  expect(await scene.evaluate(({ player }) => player.status.hidden)).toBe(false);
  await expect.poll(() => audio.jsonValue()).toMatchObject({ cityResumed: true, sewer: false, scrapes: 2 });
  expect(await scene.evaluate(({ player }) => player.actions.has("jetpack"))).toBe(false);
  await page.keyboard.up("ArrowUp");
  expect(await scene.evaluate(({ player, sewerConfig }) => {
    const { left, right } = sewerConfig.hatch;
    return player.x + player.width / 2 - (left + right) / 2;
  })).toBeCloseTo(0, 1);
  await expect.poll(y).toBeCloseTo(surfaceY, 1);
});
