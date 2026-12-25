import { expect, test } from "@playwright/test";

import type * as AudioModule from "#engine/audio";
import type * as GameModule from "#engine/game";

import type * as AmbientLoopModule from "#game/audio/load-ambient-loop";
import type * as ShaftModule from "#game/sprites/platforms/elevator/shaft";
import type * as ScaffoldModule from "#game/sprites/platforms/scaffold-frame";
import type * as ArenasModule from "#game/levels/demo/arenas";
import type * as TerminalModule from "#game/levels/demo/arenas/terminal";
import type * as PersonModule from "#game/characters/person-object";
import type { GameMenu } from "#game/menu";

test("the demo loads its street and permanent background arenas", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));

  await page.goto("/game.html");
  await expect(page.locator("#loading")).toBeHidden({ timeout: 30_000 });

  expect(errors).toEqual([]);
});

test("the shop door swaps arenas and preserves the player's health on the way back", async ({ page }) => {
  await page.goto("/game.html?run");
  const menu = page.locator("game-menu");

  await expect.poll(() => menu.evaluate((element: GameMenu) =>
    element.game?.hasWorld && element.game.status.playing
  ), { timeout: 15_000 }).toBe(true);

  const personUrl = "/src/game/characters/person-object.ts";
  const scene = await menu.evaluateHandle(async (element: GameMenu, { personUrl, audioUrl, ambientLoopUrl, terminalUrl }) => {
    const [{ PersonObject }, { getAudioContext, loadSoundBuffer }, { loadAmbientLoop }, { terminalArena }] = await Promise.all([
      import(personUrl) as Promise<typeof PersonModule>,
      import(audioUrl) as Promise<typeof AudioModule>,
      import(ambientLoopUrl) as Promise<typeof AmbientLoopModule>,
      import(terminalUrl) as Promise<typeof TerminalModule>
    ]);

    const { game } = element;
    const player = game?.camera.target;

    if (game == null || !(player instanceof PersonObject)) {
      throw new Error("The demo player was not loaded");
    }

    const { arenas } = game.world;
    const street = arenas.getByRef(arenas.refs["street"]!);
    const streetSpawn = street?.definition.arrivals?.default.spawn;

    if (street == null || streetSpawn == null) {
      throw new Error("The street arena or its arrival point was not loaded");
    }

    const [shopBuffer, cityMusic, stepBuffer, landingBuffer] = await Promise.all([
      loadSoundBuffer("/sounds/music-abandoned-shop.mp3"),
      loadAmbientLoop("/sounds/music-empty-city.mp3"),
      loadSoundBuffer("/sounds/footstep-wood.mp3"),
      loadSoundBuffer("/sounds/landing-wood.mp3")
    ]);

    const audio = getAudioContext();
    const createBufferSource = audio.createBufferSource.bind(audio);
    const music = { shopStarted: 0, shopStopped: 0, cityResumed: 0 };
    const floorAudio = { steps: 0, landings: 0 };
    audio.createBufferSource = () => {
      const source = createBufferSource();
      const start = source.start.bind(source);
      const stop = source.stop.bind(source);

      source.start = () => {
        if (source.loop && source.buffer === shopBuffer) {
          music.shopStarted++;

        } else if (source.loop && source.buffer === cityMusic.buffer) {
          music.cityResumed++;

        } else if (source.loop && source.buffer === stepBuffer) {
          floorAudio.steps++;

        } else if (!source.loop && source.buffer === landingBuffer) {
          floorAudio.landings++;
        }

        start();
      };

      source.stop = () => {
        if (source.buffer === shopBuffer) {
          music.shopStopped++;
        }

        stop();
      };

      return source;
    };

    const drawnText: string[] = [];
    const { context, inspector } = game.canvas;
    const layers: Parameters<typeof inspector.record>[0]["go"][] = [];
    const record = inspector.record.bind(inspector);
    inspector.record = (entry) => {
      if (entry.go.redrawEvent === game.canvas.events.background) {
        layers.push(entry.go);
      }

      record(entry);
    };

    game.settings.set("debug", { ...game.settings.get("debug"), objects: true });

    const fillText = context.fillText.bind(context);
    context.fillText = (text: string, x: number, y: number) => {
      drawnText.push(text);
      fillText(text, x, y);
    };

    game.canvas.events.beforeRender.on(() => {
      drawnText.length = 0;
      layers.length = 0;
    });

    const upper = await arenas.loadArena(arenas.refs["upper"]!);
    upper.autoUnload = false;
    const terminal = await arenas.loadArena(terminalArena);
    terminal.autoUnload = false;
    const outdoor = [
      street,
      upper,
      terminal,
      arenas.getByRef(arenas.refs["background"]!)!,
      arenas.getByRef(arenas.refs["transitions"]!)!
    ];

    const firstFrames: {
      oldArenaUnloaded: boolean;
      outdoorReady: boolean;
      visibleAwake: boolean;
      hasFloor: boolean;
      hasDoor: boolean;
    }[] = [];

    const frameChecks = { mixedScene: false };
    let inside = false;
    const subscription = game.canvas.events.afterRender.on(() => {
      const shopArena = arenas.getByRef(arenas.refs["shop"]!);
      const nowInside = shopArena?.loaded === true;

      if (nowInside && outdoor.some((arena) => arena.loaded)) {
        frameChecks.mixedScene = true;
      }

      if (inside === nowInside) {
        return;
      }

      inside = nowInside;
      const destination = inside ? shopArena : street;
      const source = inside ? street : shopArena;
      const floorArena = inside ? shopArena : arenas.getByRef(arenas.refs["background"]!);
      const visible = Object.values(game.world.objects.objects).flatMap(({ buffer, length }) =>
        buffer.slice(0, length).filter((object) => object.arena === destination && !object.isFarFromViewport(0))
      );

      const { x, y, width, height } = player;

      firstFrames.push({
        oldArenaUnloaded: source?.unloaded === true,
        outdoorReady: outdoor.every((arena) => inside ? arena.unloaded : arena.loaded),
        visibleAwake: visible.length > 0 && visible.every((object) => !object.status.sleeping),
        hasFloor: game.world.findCollisions(x, y - 16, x + width, y + 1, player)
          .some(({ object }) => object.arena === floorArena),
        hasDoor: game.world.findInteractCollisions(x, y, x + width, y + height, player)
          .some(({ object }) => object.arena === destination)
      });

      if (firstFrames.length === 2) {
        subscription.dispose();
      }
    });

    return { game, arenas, street, player, streetSpawn, firstFrames, frameChecks, drawnText, layers, music, floorAudio };
  }, {
    personUrl,
    audioUrl: "/src/engine/audio.ts",
    ambientLoopUrl: "/src/game/audio/load-ambient-loop.ts",
    terminalUrl: "/src/game/levels/demo/arenas/terminal.ts"
  });

  expect(await scene.evaluate(({ arenas }) => arenas.getByRef(arenas.refs["shop"]!) == null)).toBe(true);

  const roof = await scene.evaluate(({ game, player, street }) => {
    const { objects } = game.world.objects;
    const roof = Object.values(objects).flatMap(({ buffer, length }) => buffer.slice(0, length))
      .find((object) => object.arena === street && object.options.name === "Крыша магазина")!;

    const top = roof.y + roof.height;
    const x = roof.x + (roof.width - player.width) / 2;
    player.teleport(x, roof.y - player.height - 4);

    let status = 0;

    for (let distance = player.height + roof.height + 44; distance > 0; distance -= 8) {
      status |= player.move(0, Math.min(8, distance));
    }

    return { top, passedThrough: status === 0 && player.x === x && player.y > top };
  });

  expect(roof.passedThrough).toBe(true);
  await expect.poll(() => scene.evaluate(({ player }, roofTop) =>
    player.stats.onGround && Math.abs(player.y - roofTop) < 1, roof.top
  )).toBe(true);

  const hpBefore = await scene.evaluate(({ player, streetSpawn }) => {
    player.teleport(streetSpawn.x - player.width / 2, streetSpawn.y);
    player.updateStats(({ hpMax }) => ({ vx: 0, vy: 0, onGround: false, hp: hpMax - 17 }));
    return player.stats.hp;
  });

  await expect.poll(() => scene.evaluate(({ game, player }) =>
    game.world.findInteractCollisions(player.x, player.y, player.x + player.width, player.y + player.height, player)
      .some(({ object }) => object.options.name === "Дверь магазина")
  )).toBe(true);

  await expect.poll(() => scene.evaluate(({ drawnText }) => drawnText.includes("Войти в магазин"))).toBe(true);

  await scene.evaluate(({ player, streetSpawn }) => {
    player.teleport(streetSpawn.x - 180, streetSpawn.y);
  });
  await expect.poll(() => scene.evaluate(({ drawnText }) => drawnText.includes("Войти в магазин"))).toBe(false);

  await scene.evaluate(({ player, streetSpawn }) => {
    player.teleport(streetSpawn.x - player.width / 2, streetSpawn.y);
  });
  await expect.poll(() => scene.evaluate(({ drawnText }) => drawnText.includes("Войти в магазин"))).toBe(true);
  await page.keyboard.press("KeyE");

  await expect.poll(() => scene.evaluate(({ arenas, player, street }) => {
    const shop = arenas.getByRef(arenas.refs["shop"]!);
    const spawn = shop?.definition.arrivals?.default.spawn;
    return {
      shopLoaded: shop?.loaded === true,
      streetUnloaded: street.unloaded,
      inside: spawn != null && Math.abs(player.x + player.width / 2 - spawn.x) < 1 && Math.abs(player.y - spawn.y) < 1,
      standing: player.stats.onGround
    };
  })).toEqual({ shopLoaded: true, streetUnloaded: true, inside: true, standing: true });
  expect(await scene.evaluate(({ music }) => music)).toEqual({ shopStarted: 1, shopStopped: 0, cityResumed: 0 });

  const floorAudioBefore = await scene.evaluate(({ player, floorAudio }) => {
    player.teleport(player.x - 180, player.y + 90);
    return { ...floorAudio };
  });

  await expect.poll(() => scene.evaluate(({ floorAudio }) => floorAudio.landings))
    .toBeGreaterThan(floorAudioBefore.landings);

  await page.keyboard.down("ArrowRight");

  try {
    await expect.poll(() => scene.evaluate(({ floorAudio }) => floorAudio.steps))
      .toBeGreaterThan(floorAudioBefore.steps);

  } finally {
    await page.keyboard.up("ArrowRight");
  }

  const loot = await scene.evaluate(({ arenas, game, player }) => {
    const shop = arenas.getByRef(arenas.refs["shop"]!);
    const objects = Object.values(game.world.objects.objects).flatMap(({ buffer, length }) => buffer.slice(0, length));
    const loot = objects.filter((object) => object.arena === shop && object.options.stateKey != null);
    const fuel = loot.find((object) => object.options.stateKey === "fuelByCrate")!;
    player.updateStats(({ fuelMax }) => ({ fuel: fuelMax - 30 }));
    player.teleport(fuel.x, fuel.y);
    return loot.map((object) => object.options.stateKey);
  });

  expect(loot.sort()).toEqual(["fuelByCounter", "fuelByCrate", "medkitByShelf", "medkitByWall"]);

  await expect.poll(() => scene.evaluate(({ player }) => player.stats.fuelMax - player.stats.fuel)).toBe(10);

  await scene.evaluate(({ arenas, player }) => {
    const { spawn } = arenas.getByRef(arenas.refs["shop"]!)!.definition.arrivals!.default;
    player.teleport(spawn.x - player.width / 2, spawn.y);
  });

  await expect.poll(() => scene.evaluate(({ drawnText }) => drawnText.includes("Выйти на улицу"))).toBe(true);
  await page.keyboard.press("KeyE");

  await expect.poll(() => scene.evaluate(({ arenas, game, player, streetSpawn, street }) => ({
    shopUnloaded: arenas.getByRef(arenas.refs["shop"]!)?.unloaded === true,
    sameStreet: arenas.getByRef(arenas.refs["street"]!) === street && street.loaded,
    samePlayer: game.camera.target === player && !player.destroyed,
    outside: Math.abs(player.x + player.width / 2 - streetSpawn.x) < 1 && Math.abs(player.y - streetSpawn.y) < 1,
    standing: player.stats.onGround,
    playing: game.status.playing,
    hp: player.stats.hp
  }))).toEqual({
    shopUnloaded: true, sameStreet: true, samePlayer: true, outside: true, standing: true, playing: true, hp: hpBefore
  });

  const readyFrame = { oldArenaUnloaded: true, outdoorReady: true, visibleAwake: true, hasFloor: true, hasDoor: true };
  expect(await scene.evaluate(({ firstFrames }) => firstFrames)).toEqual([readyFrame, readyFrame]);
  expect(await scene.evaluate(({ frameChecks }) => frameChecks.mixedScene)).toBe(false);
  expect(await scene.evaluate(({ music }) => music)).toEqual({ shopStarted: 1, shopStopped: 1, cityResumed: 1 });

  await expect.poll(() => scene.evaluate(({ arenas, layers }) => {
    const background = arenas.getByRef(arenas.refs["background"]!);
    const lastBackground = layers.findLastIndex((object) => object.arena === background);
    const facade = layers.findIndex((object) => object.options.name === "Магазин у дороги");
    return lastBackground >= 0 && facade > lastBackground;
  })).toBe(true);

  const scaffoldUrl = "/src/game/sprites/platforms/scaffold-frame.ts";
  await scene.evaluate(({ game, player }) => {
    player.teleport(3000, player.y);
    game.camera.x = 2500;
  });
  await expect.poll(() => scene.evaluate(async ({ arenas, layers, street }, url) => {
    const { scaffoldFrame } = await import(url) as typeof ScaffoldModule;
    const background = arenas.getByRef(arenas.refs["background"]!);
    const lastBackground = layers.findLastIndex((object) => object.arena === background);
    const scaffold = layers.findIndex((object) => object.arena === street && object.options.show === scaffoldFrame);
    return lastBackground >= 0 && scaffold > lastBackground;
  }, scaffoldUrl)).toBe(true);

  await scene.evaluate(({ player, streetSpawn }) => {
    player.teleport(streetSpawn.x - player.width / 2, streetSpawn.y);
  });
  await expect.poll(() => scene.evaluate(({ drawnText }) => drawnText.includes("Войти в магазин"))).toBe(true);

  await page.keyboard.press("KeyE");
  await expect.poll(() => scene.evaluate(({ arenas, game, street }) => {
    const shop = arenas.getByRef(arenas.refs["shop"]!);

    if (!street.unloaded || !shop?.loaded) {
      return null;
    }

    return Object.values(game.world.objects.objects).flatMap(({ buffer, length }) =>
      buffer.slice(0, length).filter((object) => object.arena === shop && object.options.stateKey != null)
        .map((object) => object.options.stateKey)
    ).sort();
  })).toEqual(["fuelByCounter", "medkitByShelf", "medkitByWall"]);
});

test("the shop opens when its soundtrack is unavailable", async ({ page }) => {
  await page.route("**/sounds/music-abandoned-shop.mp3", (route) => route.fulfill({ status: 404 }));
  await page.goto("/game.html?run");
  const menu = page.locator("game-menu");

  await expect.poll(() => menu.evaluate((element: GameMenu) =>
    element.game?.hasWorld && element.game.status.playing
  )).toBe(true);

  const failedMusic = page.waitForResponse((response) =>
    response.url().endsWith("/sounds/music-abandoned-shop.mp3") && response.status() === 404
  );

  const inShop = await menu.evaluate(async (element: GameMenu) => {
    const { world, camera } = element.game!;
    const { arenas } = world;
    const street = arenas.getByRef(arenas.refs["street"]!)!;

    await street.transitionTo(arenas.refs["shop"]!, camera.target!);
    return street.unloaded && arenas.getByRef(arenas.refs["shop"]!)?.loaded === true;
  });

  await failedMusic;
  expect(inShop).toBe(true);
});

test("the shop basement has working exits to the shop and directly to the street", async ({ page }) => {
  await page.goto("/game.html?run");
  const menu = page.locator("game-menu");

  await expect.poll(() => menu.evaluate((element: GameMenu) =>
    element.game?.hasWorld && element.game.status.playing
  )).toBe(true);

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
  await expect.poll(() => menu.evaluate((element: GameMenu) => {
    const { camera, canvas, world } = element.game!;
    const focus = world.arenas.getByRef(world.arenas.refs["basement"]!)!.definition.arrivals!.default.cameraFocus!;
    return camera.y + canvas.height / 2 - focus.y;
  })).toBe(0);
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
  expect(await menu.evaluate((element: GameMenu) => element.game!.camera.fixedCenterY)).toBeUndefined();
});

test("scaffold transition loads the upper arena after the street unloads", async ({ page }) => {
  await page.goto("/tests/fixture.html");

  const result = await page.evaluate(async ({ gameUrl, arenasUrl, personUrl }) => {
    const [{ Camera, Game, RenderCanvas, World }, { createDemoArenas }, { PersonObject }] = await Promise.all([
      import(gameUrl) as Promise<typeof GameModule>,
      import(arenasUrl) as Promise<typeof ArenasModule>,
      import(personUrl) as Promise<typeof PersonModule>
    ]);

    const canvas = new RenderCanvas(document.getElementById("game") as HTMLCanvasElement, {
      width: 900, height: 650, backend: "2d"
    });

    const game = Game.camera(new Camera()).create(canvas);

    try {
      const declaration = createDemoArenas();
      const world = await game.loadLevel(async () => new World({
        persistentObjects: [[PersonObject, { x: 3000, y: 2500 }]],
        arenas: declaration
      }));

      canvas.stop();

      const player = world.objects.get(PersonObject.kind, 0)!;
      const street = world.arenas.getByRef(declaration.refs.street)!;
      const transitions = world.arenas.getByRef(declaration.refs.transitions)!;

      await world.arenas.unloadArena(street);
      game.settings.set("sleep", { distanceScreens: 1 });
      game.sleep.sync();

      const boundary = world.findInteractCollisions(
        player.x, player.y, player.x + player.width, player.y + player.height
      ).find(({ object }) => object.arena === transitions)?.object;

      boundary?.visit(player);
      await new Promise<void>((resolve) => setTimeout(resolve, 0));

      return {
        streetLoaded: street.loaded,
        transitionsLoaded: transitions.loaded,
        boundaryFound: boundary != null,
        boundarySleeping: boundary?.status.sleeping,
        upperLoaded: world.arenas.getByRef(declaration.refs.upper)?.loaded === true
      };

    } finally {
      game.destroy();
    }
  }, {
    gameUrl: "/src/engine/game.ts",
    arenasUrl: "/src/game/levels/demo/arenas.ts",
    personUrl: "/src/game/characters/person-object.ts"
  });

  expect(result).toEqual({
    streetLoaded: false,
    transitionsLoaded: true,
    boundaryFound: true,
    boundarySleeping: false,
    upperLoaded: true
  });
});

test("street ambience follows its arena lifecycle", async ({ page }) => {
  await page.goto("/tests/fixture.html");

  const result = await page.evaluate(async ({ audioUrl, gameUrl, arenasUrl, ambientLoopUrl }) => {
    const [{ getAudioContext, loadSound, loadSoundBuffer }, { Camera, Game, RenderCanvas, World }, { createDemoArenas }, { loadAmbientLoop }] = await Promise.all([
      import(audioUrl) as Promise<typeof AudioModule>,
      import(gameUrl) as Promise<typeof GameModule>,
      import(arenasUrl) as Promise<typeof ArenasModule>,
      import(ambientLoopUrl) as Promise<typeof AmbientLoopModule>
    ]);

    const context = getAudioContext();
    const [
      { buffer: streetBuffer },
      { buffer: musicBuffer },
      { buffer: fadedStreet },
      { buffer: sameFade },
      { buffer: differentFade },
      rawStreet
    ] = await Promise.all([
      loadAmbientLoop("/sounds/street.mp3", { effects: { fadeIn: { durationMs: 80 } } }),
      loadAmbientLoop("/sounds/music-empty-city.mp3"),
      loadAmbientLoop("/sounds/street.mp3"),
      loadSound("/sounds/street.mp3", {
        loop: true,
        volume: 0.5,
        effects: { fadeEdges: { inMs: 15, outMs: 15 }, fadeIn: { durationMs: 80 } }
      }),
      loadSound("/sounds/street.mp3", {
        loop: true,
        volume: 1,
        effects: { fadeEdges: { inMs: 30, outMs: 15 } }
      }),
      loadSoundBuffer("/sounds/street.mp3")
    ]);

    const hasSilentEdges = (buffer: AudioBuffer) => {
      for (let channel = 0; channel < buffer.numberOfChannels; channel++) {
        const samples = buffer.getChannelData(channel);
        if (samples[0] !== 0 || samples[samples.length - 1] !== 0) {
          return false;
        }
      }

      return true;
    };

    const ambience = new Map([[streetBuffer, "street"], [musicBuffer, "music"]] as const);
    const createBufferSource = context.createBufferSource.bind(context);
    const starts = { street: 0, music: 0 };
    const stops = { street: 0, music: 0 };
    const snapshot = () => ({
      street: [starts.street, stops.street],
      music: [starts.music, stops.music]
    });

    context.createBufferSource = () => {
      const source = createBufferSource();
      const start = source.start.bind(source);
      const stop = source.stop.bind(source);

      source.start = () => {
        const kind = source.buffer == null ? undefined : ambience.get(source.buffer);
        if (source.loop && kind != null) {
          starts[kind]++;
        }

        start();
      };

      source.stop = () => {
        const kind = source.buffer == null ? undefined : ambience.get(source.buffer);
        if (source.loop && kind != null) {
          stops[kind]++;
        }

        stop();
      };

      return source;
    };

    const element = document.getElementById("game") as HTMLCanvasElement;
    const canvas = new RenderCanvas(element, { width: 900, height: 650, backend: "2d" });
    const game = Game.camera(new Camera()).create(canvas);

    try {
      const declaration = createDemoArenas();
      const world = await game.loadLevel(async () => new World({
        persistentObjects: [],
        arenas: declaration,
        music: {
          url: "/sounds/music-empty-city.mp3",
          volume: 0.3,
          effects: { fadeEdges: { inMs: 15, outMs: 15 } }
        }
      }));

      const street = world.arenas.getByRef(declaration.refs.street)!;

      canvas.stop();
      const loaded = snapshot();

      await world.arenas.unloadArena(street);
      const unloaded = snapshot();

      await world.arenas.restoreArena(street);
      return {
        loaded,
        unloaded,
        restored: snapshot(),
        musicHasSilentEdges: hasSilentEdges(musicBuffer),
        sameFadeReusesBuffer: sameFade === fadedStreet,
        differentFadeHasSeparateBuffer: differentFade !== fadedStreet && differentFade !== rawStreet,
        streetUsesRawBuffer: streetBuffer === rawStreet
      };

    } finally {
      context.createBufferSource = createBufferSource;
      game.destroy();
    }
  }, {
    audioUrl: "/src/engine/audio.ts",
    gameUrl: "/src/engine/game.ts",
    arenasUrl: "/src/game/levels/demo/arenas.ts",
    ambientLoopUrl: "/src/game/audio/load-ambient-loop.ts"
  });

  expect(result).toEqual({
    loaded: { street: [1, 0], music: [1, 0] },
    unloaded: { street: [1, 1], music: [1, 0] },
    restored: { street: [2, 1], music: [1, 0] },
    musicHasSilentEdges: true,
    sameFadeReusesBuffer: true,
    differentFadeHasSeparateBuffer: true,
    streetUsesRawBuffer: true
  });
});

test("the shaft remains visible above the elevator after the background arena loads", async ({ page }) => {
  await page.goto("/tests/fixture.html");

  const { visible, hidden } = await page.evaluate(async ({ gameUrl, arenasUrl, shaftUrl }) => {
    const [{ Camera, Game, RenderCanvas, World }, { createDemoArenas }, { elevatorShaft }] = await Promise.all([
      import(gameUrl) as Promise<typeof GameModule>,
      import(arenasUrl) as Promise<typeof ArenasModule>,
      import(shaftUrl) as Promise<typeof ShaftModule>
    ]);

    const element = document.getElementById("game") as HTMLCanvasElement;
    const canvas = new RenderCanvas(element, { width: 900, height: 650, backend: "2d", backgroundColor: "#080E1F" });
    const game = Game.camera(new Camera()).create(canvas);
    const world = await game.loadLevel(async () => new World({
      persistentObjects: [],
      arenas: createDemoArenas()
    }));

    canvas.stop();
    game.camera.x = 2700;
    game.camera.y = 900;

    const shaft = Object.values(world.objects.objects)
      .flatMap((store) => store.buffer.slice(0, store.length))
      .find((object) => object.options.show === elevatorShaft);

    if (shaft == null) {
      throw new Error("Elevator shaft was not created");
    }

    const ctx = element.getContext("2d")!;
    const pixel = () => Array.from(ctx.getImageData(200, 200, 1, 1).data);
    const render = () => {
      canvas.clear();
      canvas.events.background.emit({ ctx: canvas.context, delta: 0.016, now: 16 });
    };

    render();
    const visible = pixel();

    shaft.status.sleep();
    render();
    const hidden = pixel();

    game.destroy();

    return { visible, hidden };
  }, {
    gameUrl: "/src/engine/game.ts",
    arenasUrl: "/src/game/levels/demo/arenas.ts",
    shaftUrl: "/src/game/sprites/platforms/elevator/shaft.ts"
  });

  expect(visible).not.toEqual(hidden);
});
