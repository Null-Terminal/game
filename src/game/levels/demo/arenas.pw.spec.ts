import { expect, test } from "@playwright/test";

import type * as AudioModule from "#engine/audio";
import type * as GameModule from "#engine/game";

import type * as AmbientLoopModule from "#game/audio/load-ambient-loop";
import type * as ShaftModule from "#game/sprites/platforms/elevator/shaft";
import type * as ArenasModule from "#game/levels/demo/arenas";
import type * as PersonModule from "#game/characters/person-object";
import type * as BoundaryModule from "#game/world/arena-boundary-object";

test("the demo loads its street and permanent background arenas", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));

  await page.goto("/game.html");
  await expect(page.locator("#loading")).toBeHidden({ timeout: 30_000 });

  expect(errors).toEqual([]);
});

test("scaffold transition loads the upper arena after the street unloads", async ({ page }) => {
  await page.goto("/tests/fixture.html");

  const result = await page.evaluate(async ({ gameUrl, arenasUrl, personUrl, boundaryUrl }) => {
    const [{ Camera, Game, RenderCanvas, World }, { createDemoArenas }, { PersonObject }, { ArenaBoundaryObject }] = await Promise.all([
      import(gameUrl) as Promise<typeof GameModule>,
      import(arenasUrl) as Promise<typeof ArenasModule>,
      import(personUrl) as Promise<typeof PersonModule>,
      import(boundaryUrl) as Promise<typeof BoundaryModule>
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
      ).map(({ object }) => object).find((object) => object instanceof ArenaBoundaryObject) as InstanceType<typeof ArenaBoundaryObject> | undefined;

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
    personUrl: "/src/game/characters/person-object.ts",
    boundaryUrl: "/src/game/world/arena-boundary-object.ts"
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
      const world = await game.loadLevel(async () => new World({ persistentObjects: [], arenas: declaration }));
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
