import { expect, test, type JSHandle, type Page } from "@playwright/test";

import type * as fixture from "#engine/game-objects/game-object/tests/fixture";

test("reusing an object resets its position and size", async ({ page }) => {
  const scene = await createScene(page);

  const result = await scene.evaluate(({ pool, createProbe, destroy }) => {
    const first = createProbe({ x: 42, y: 24 });
    first.object.resize(9, 4);

    pool.delete(...first.pointer);

    const second = createProbe();
    const result = {
      reused: second.object === first.object,
      geometry: [second.object.x, second.object.y, second.object.width, second.object.height]
    };

    destroy();

    return result;
  });

  expect(result).toEqual({ reused: true, geometry: [0, 0, 0, 0] });
});

test("an accept factory returning null skips the child", async ({ page }) => {
  const scene = await createScene(page);

  const refs = await scene.evaluate(({ createProbe, destroy }) => {
    try {
      const { object } = createProbe({ accept: { skipped: () => null } });
      return Object.keys(object.refs);
    } finally {
      destroy();
    }
  });

  expect(refs).toEqual([]);
});

test("pool reuse starts a fresh destruction lifecycle", async ({ page }) => {
  const scene = await createScene(page);

  const result = await scene.evaluate(({ pool, createProbe, destroy }) => {
    const first = createProbe();
    const firstSignal = first.object.abortSignal;
    let cleanups = 0;

    first.object.onDestroy(() => cleanups++);
    pool.delete(...first.pointer);

    const second = createProbe();
    const secondSignal = second.object.abortSignal;
    const afterReuse = cleanups;
    const signalRenewed = firstSignal !== secondSignal && firstSignal.aborted && !secondSignal.aborted;

    second.object.onDestroy(() => cleanups++);
    pool.delete(...second.pointer);

    const result = {
      reused: second.object === first.object,
      afterReuse,
      signalRenewed,
      cleanups,
      secondSignalAborted: secondSignal.aborted
    };

    destroy();
    return result;
  });

  expect(result).toEqual({
    reused: true,
    afterReuse: 1,
    signalRenewed: true,
    cleanups: 2,
    secondSignalAborted: true
  });
});

test("destroying an object removes its movement subscription", async ({ page }) => {
  const scene = await createScene(page);

  const result = await scene.evaluate(({ pool, canvas, createProbe, destroy }) => {
    const first = createProbe({ movement: { at: (distance) => [distance, 0] } });
    const subscribed = canvas.events.beforeRender.size;

    pool.delete(...first.pointer);
    const removed = canvas.events.beforeRender.size;

    const second = createProbe();
    const result = {
      subscribed,
      removed,
      reused: second.object === first.object,
      afterReuse: canvas.events.beforeRender.size
    };

    destroy();

    return result;
  });

  expect(result).toEqual({ subscribed: 2, removed: 1, reused: true, afterReuse: 1 });
});

test("destroy releases its pool slot and reindexes the last object", async ({ page }) => {
  const scene = await createScene(page);

  const result = await scene.evaluate(({ pool, createProbe, destroy }) => {
    const first = createProbe();
    const second = createProbe();

    first.object.destroy();
    first.object.destroy();

    const result = {
      firstDestroyed: first.object.destroyed,
      moved: pool.get(...first.pointer) === second.object,
      movedIndex: second.object.poolPointer[1],
      activeCount: pool.objects[first.pointer[0]]!.length
    };

    destroy();

    return result;
  });

  expect(result).toEqual({
    firstDestroyed: true,
    moved: true,
    movedIndex: 0,
    activeCount: 1
  });
});

test("destroy releases its pool slot when a destructor fails", async ({ page }) => {
  const scene = await createScene(page);

  const result = await scene.evaluate(({ pool, createProbe, destroy }) => {
    const { object, pointer } = createProbe();
    object.onDestroy(() => {
      throw new Error("cleanup failed");
    });

    let error = "";

    try {
      object.destroy();

    } catch (cause) {
      error = cause instanceof Error ? cause.message : String(cause);
    }

    const result = {
      error,
      destroyed: object.destroyed,
      activeCount: pool.objects[pointer[0]]!.length
    };

    destroy();

    return result;
  });

  expect(result).toEqual({ error: "cleanup failed", destroyed: true, activeCount: 0 });
});

test("inspection shows the top object or every overlapping object in draw order", async ({ page }) => {
  const scene = await createScene(page);

  const result = await scene.evaluate(({ canvas, createProbe, destroy }) => {
    const first = createProbe({ x: 10, y: 10, name: "behind", debug: { inspect: true } }).object;
    const second = createProbe({ x: 10, y: 10, name: "front", debug: { inspect: true } }).object;

    for (const object of [first, second]) {
      object.resize(20, 20);
      object.play(function still() {
        return { draw() {} };
      });
    }

    const { context } = canvas;
    canvas.events.main.emit({ ctx: context, now: 1, delta: 0 });

    const tables: unknown[] = [];
    const original = console.table;
    console.table = (rows) => tables.push(rows);

    try {
      const bounds = canvas.canvas.getBoundingClientRect();
      const click = new MouseEvent("click", {
        clientX: bounds.left + bounds.width * 0.2,
        clientY: bounds.top + bounds.height * 0.8
      });

      canvas.canvas.dispatchEvent(click);
      canvas.canvas.dispatchEvent(new MouseEvent("click", {
        clientX: click.clientX,
        clientY: click.clientY,
        ctrlKey: true
      }));

    } finally {
      console.table = original;
    }

    destroy();

    return tables;
  });

  expect(result).toMatchObject([
    [{ type: "Probe", name: "front", animation: "still", status: "active", layer: "main", drawOrder: 2 }],
    [
      { name: "behind", drawOrder: 1 },
      { name: "front", drawOrder: 2 }
    ]
  ]);
});

test("inspection keeps the animation shown in the last rendered frame", async ({ page }) => {
  const scene = await createScene(page);

  const result = await scene.evaluate(({ canvas, createProbe, destroy }) => {
    const { object } = createProbe({ x: 10, y: 10, debug: { inspect: true } });
    object.resize(20, 20);

    object.play(function first() {
      return { draw() {} };
    });

    const ctx = canvas.context;
    canvas.events.main.emit({ ctx, now: 1, delta: 0 });

    object.play(function second() {
      return { draw() {} };
    });

    let rows: unknown[] = [];
    const original = console.table;
    console.table = (value) => { rows = value; };

    try {
      const rect = canvas.canvas.getBoundingClientRect();
      canvas.canvas.dispatchEvent(new MouseEvent("click", {
        clientX: rect.left + rect.width * 0.2,
        clientY: rect.top + rect.height * 0.8
      }));

    } finally {
      console.table = original;
      destroy();
    }

    return rows;
  });

  expect(result).toMatchObject([{ animation: "first" }]);
});

test("an offscreen bitmap keeps advancing and emitting frame events", async ({ page }) => {
  const scene = await createScene(page);

  const result = await scene.evaluate(({ canvas, createAnimatedProbe, createColorAnimation, destroy }) => {
    const { object } = createAnimatedProbe();
    const animation = createColorAnimation();
    animation.name = "test";
    object.x = 1000;
    object.y = 10;
    const events: string[] = [];
    object.animation.events.test.on((id) => events.push(id));
    object.play(animation);

    try {
      const ctx = canvas.context;
      canvas.events.main.emit({ ctx, now: 1, delta: 0 });
      canvas.events.main.emit({ ctx, now: 121, delta: 0.025 });

      object.x = 10;
      canvas.events.main.emit({ ctx, now: 122, delta: 0.001 });
      const pixel = [...canvas.canvas.getContext("2d")!.getImageData(10, 89, 1, 1).data];
      return { events, pixel };
    } finally {
      destroy();
      animation.image.close();
    }
  });

  expect(result).toEqual({ events: ["red", "red", "blue"], pixel: [0, 0, 255, 255] });
});

test("animation hooks follow play, sprite IDs and stop while offscreen", async ({ page }) => {
  const scene = await createScene(page);

  const result = await scene.evaluate(({ canvas, createAnimatedProbe, createColorAnimation, registerAnimationHook, destroy }) => {
    const { object } = createAnimatedProbe();
    const events: unknown[] = [];
    registerAnimationHook("record", {
      play: (_animation, value) => () => {
        events.push(value);
        return () => { events.push("cleanup"); };
      },

      frame: (_animation, value) => () => { events.push(value); },
      stop: (_animation, value) => () => { events.push(value); }
    });

    const animation = createColorAnimation({
      play: { record: "play" },
      frames: { red: { record: "red" }, blue: { record: "blue" } },
      stop: { record: "stop" }
    });

    object.x = 1000;
    object.play(animation);

    try {
      const ctx = canvas.context;
      for (const now of [1, 51, 101, 102, 152, 201, 202]) {
        canvas.events.main.emit({ ctx, now, delta: 0 });
      }

      object.play(() => ({ draw() {} }));
      canvas.events.main.emit({ ctx, now: 203, delta: 0 });
      return events;
    } finally {
      destroy();
      animation.image.close();
    }
  });

  expect(result).toEqual(["play", "red", "blue", "red", "cleanup", "stop"]);
});

test("animation listeners do not survive pool reuse", async ({ page }) => {
  const scene = await createScene(page);

  const result = await scene.evaluate(({ pool, createAnimatedProbe, destroy }) => {
    const first = createAnimatedProbe();
    const event = first.object.animation.events.test;

    event.on(() => {});
    const subscribed = event.size;

    pool.delete(...first.pointer);

    const second = createAnimatedProbe();
    const result = {
      subscribed,
      removed: event.size,
      reused: second.object === first.object,
      afterReuse: second.object.animation.events.test.size
    };

    destroy();

    return result;
  });

  expect(result).toEqual({ subscribed: 1, removed: 0, reused: true, afterReuse: 0 });
});

test("a failed subclass creation rolls back the pool", async ({ page }) => {
  const scene = await createScene(page);

  const result = await scene.evaluate(({ pool, createFailingProbe, destroy }) => {
    let error = "";

    try {
      createFailingProbe();

    } catch (cause) {
      error = cause instanceof Error ? cause.message : String(cause);
    }

    const entries = Object.values(pool.objects).reduce((count, store) => count + store.length, 0);

    destroy();

    return { error, entries };
  });

  expect(result).toEqual({ error: "late failure", entries: 0 });
});

test("play preserves auxiliary render listeners until destroy", async ({ page }) => {
  const scene = await createScene(page);

  const result = await scene.evaluate(({ createProbe, canvas, destroy }) => {
    const { object } = createProbe();
    let ticks = 0;

    object.render.on(canvas.events.main, () => {
      ticks++;
    });

    object.play(() => ({ draw() {} }));
    object.play(() => ({ draw() {} }));

    const subscribed = canvas.events.main.size;

    const ctx = canvas.context;
    canvas.events.main.emit({ ctx, now: 1, delta: 0.016 });

    object.destroy();

    const result = {
      subscribed,
      ticks,
      remaining: canvas.events.main.size,
      playing: object.nowPlaying
    };

    destroy();

    return result;
  });

  expect(result).toEqual({ subscribed: 2, ticks: 1, remaining: 0, playing: null });
});

test("switching playback keeps its render position and restarts elapsed time", async ({ page }) => {
  const scene = await createScene(page);

  const result = await scene.evaluate(({ createProbe, canvas, destroy }) => {
    const { object } = createProbe();
    const calls: string[] = [];
    const elapsed: number[] = [];
    const ctx = canvas.context;

    object.play(() => ({
      draw: (frame) => {
        calls.push("first");
        elapsed.push(frame.elapsed);
      }
    }));

    canvas.events.main.on(() => calls.push("later"));

    const emit = (now: number) => {
      canvas.events.main.emit({ ctx, now, delta: 1 });
    };

    emit(1);
    emit(2);

    object.play(() => ({
      draw: (frame) => {
        calls.push("second");
        elapsed.push(frame.elapsed);
      }
    }));

    emit(3);
    emit(4);

    destroy();

    return { calls, elapsed };
  });

  expect(result).toEqual({
    calls: ["first", "later", "first", "later", "second", "later", "second", "later"],
    elapsed: [0, 1, 0, 1]
  });
});

test("object sound follows object sleep and game pause, then stops on destroy", async ({ page }) => {
  const scene = await createScene(page);

  const result = await scene.evaluate(({
    createProbe, createFailingSoundProbe, createSoundAnimation, game, destroy, getAudioContext
  }) => {
    const context = getAudioContext();
    const buffer = context.createBuffer(1, 4096, context.sampleRate);
    const originalCreate = context.createBufferSource.bind(context);
    const sources: AudioBufferSourceNode[] = [];
    let starts = 0;
    let stops = 0;

    context.createBufferSource = () => {
      const source = originalCreate();
      const start = source.start.bind(source);
      const stop = source.stop.bind(source);

      source.start = () => {
        starts++;
        start();
      };

      source.stop = () => {
        stops++;
        stop();
      };

      sources.push(source);
      return source;
    };

    try {
      const { object } = createProbe();
      const animation = createSoundAnimation(buffer);
      // Include the game music subscription in the baseline.
      void game.audio;
      const listeners = () => [object.status.events.sleepChange.size, game.status.events.change.size] as const;
      const [objectListeners, gameListeners] = listeners();
      const soundListeners = () => [
        object.status.events.sleepChange.size - objectListeners,
        game.status.events.change.size - gameListeners
      ];

      const remainingListeners = () => [
        object.status.events.sleepChange.size,
        game.status.events.change.size - gameListeners
      ];

      const originalSound = object.sound;

      originalSound.play(animation.sounds.default);
      originalSound.ensurePlaying(animation.sounds.default);
      const subscribed = soundListeners();

      originalSound.reset();
      const manuallyReset = soundListeners();
      originalSound.play(animation.sounds.default);
      const rebound = soundListeners();

      object.status.sleep();
      object.status.wake();
      game.status.pause();
      game.status.resume();
      object.destroy();
      const released = remainingListeners();
      let deadPlayRejected = false;

      try {
        originalSound.play(animation.sounds.default);

      } catch {
        deadPlayRejected = true;
      }

      const reused = createProbe().object;
      const reusedSound = reused.sound;
      reusedSound.play(animation.sounds.default);
      const resubscribed = soundListeners();
      reused.destroy();

      let failure = "";

      try {
        createFailingSoundProbe(animation);

      } catch (error) {
        failure = error instanceof Error ? error.message : String(error);
      }

      return {
        bufferReady: buffer.duration > 0,
        reused: reused === object,
        deadPlayRejected,
        soundReused: reusedSound === originalSound,
        failure,
        subscribed,
        manuallyReset,
        rebound,
        released,
        resubscribed,
        cleared: remainingListeners(),
        sources: sources.length,
        looped: sources.every((source) => source.loop),
        starts,
        stops
      };

    } finally {
      context.createBufferSource = originalCreate;
      destroy();
    }
  });

  expect(result).toEqual({
    bufferReady: true,
    reused: true,
    deadPlayRejected: true,
    soundReused: true,
    failure: "Sound probe initialization failed",
    subscribed: [1, 1],
    manuallyReset: [0, 0],
    rebound: [1, 1],
    released: [0, 0],
    resubscribed: [1, 1],
    cleared: [0, 0],
    sources: 6,
    looped: true,
    starts: 6,
    stops: 6
  });
});

test("waking restarts looped sounds without replaying one-shot sounds", async ({ page }) => {
  const scene = await createScene(page);

  const result = await scene.evaluate(({ createProbe, destroy, getAudioContext }) => {
    const context = getAudioContext();
    const createBufferSource = context.createBufferSource.bind(context);
    let starts = 0;

    context.createBufferSource = () => {
      const source = createBufferSource();
      const start = source.start.bind(source);

      source.start = () => {
        starts++;
        start();
      };

      return source;
    };

    try {
      const { object } = createProbe();
      const buffer = context.createBuffer(1, context.sampleRate, context.sampleRate);
      const oneShot = { buffer, loop: false, volume: 1 };
      const loop = { buffer, loop: true, volume: 1 };

      object.sound.play(oneShot);
      object.sound.play(loop);
      const initial = starts;

      object.status.sleep();
      object.status.wake();
      const afterWake = starts;

      object.sound.play(oneShot);
      return { initial, afterWake, explicitReplay: starts };

    } finally {
      context.createBufferSource = createBufferSource;
      destroy();
    }
  });

  expect(result).toEqual({ initial: 2, afterWake: 3, explicitReplay: 4 });
});

test("animation default sound follows playback while manual sounds remain independent", async ({ page }) => {
  const scene = await createScene(page);

  const result = await scene.evaluate(({
    createProbe, createSoundAnimation, createSilentAnimation, destroy, getAudioContext
  }) => {
    const context = getAudioContext();
    const buffer = context.createBuffer(1, 4096, context.sampleRate);
    const originalCreate = context.createBufferSource.bind(context);
    const originalCreateGain = context.createGain.bind(context);
    const gains: GainNode[] = [];
    let starts = 0;
    let stops = 0;

    const { object } = createProbe();
    void object.game.audio;

    context.createBufferSource = () => {
      const source = originalCreate();
      const start = source.start.bind(source);
      const stop = source.stop.bind(source);

      source.start = () => {
        starts++;
        start();
      };

      source.stop = () => {
        stops++;
        stop();
      };

      return source;
    };

    context.createGain = () => {
      const gain = originalCreateGain();
      gains.push(gain);
      return gain;
    };

    try {
      const animation = createSoundAnimation(buffer);
      const silent = createSilentAnimation();
      const counts = () => [starts, stops];

      object.play(animation);
      const first = counts();
      const baseVolume = Number(gains[0]!.gain.value.toFixed(2));

      object.sound.volume = 0.5;
      const adjustedVolume = Number(gains[0]!.gain.value.toFixed(2));

      object.ensurePlaying(animation);
      const ensured = counts();

      object.play(animation);
      const restarted = counts();

      const manual = { buffer, loop: true, volume: 0.2 };
      object.sound.play(manual);
      object.sound.ensurePlaying(manual);
      const manualEnsured = counts();

      object.play(silent);
      const silentAnimation = counts();

      const proceduralSounds = {
        default: { buffer, loop: true, volume: 0.6 },
        cue: { buffer, loop: false, volume: 0.8 }
      };

      object.play(() => ({ draw() {}, sounds: proceduralSounds }));
      const proceduralDefault = counts();

      object.sound.play(proceduralSounds.cue);
      object.play(silent);
      const proceduralStopped = counts();

      object.destroy();
      const resetVolume = object.sound.volume;

      return {
        first, ensured, restarted, manualEnsured, silentAnimation,
        proceduralDefault, proceduralStopped, destroyed: counts(),
        baseVolume, adjustedVolume, resetVolume,
        volumes: gains.map((gain) => Number(gain.gain.value.toFixed(2)))
      };

    } finally {
      context.createBufferSource = originalCreate;
      context.createGain = originalCreateGain;
      destroy();
    }
  });

  expect(result).toEqual({
    first: [1, 0],
    ensured: [1, 0],
    restarted: [2, 1],
    manualEnsured: [3, 1],
    silentAnimation: [3, 2],
    proceduralDefault: [4, 2],
    proceduralStopped: [5, 3],
    destroyed: [5, 5],
    baseVolume: 0.4,
    adjustedVolume: 0.2,
    resetVolume: 1,
    volumes: [0.2, 0.2, 0.1, 0.3, 0.4]
  });
});

test("game audio settings update effect and music buses", async ({ page }) => {
  const scene = await createScene(page);

  const result = await scene.evaluate(({ createProbe, destroy, getAudioContext }) => {
    const context = getAudioContext();
    const originalCreateGain = context.createGain.bind(context);
    const gains: GainNode[] = [];

    context.createGain = () => {
      const gain = originalCreateGain();
      gains.push(gain);
      return gain;
    };

    try {
      const { object } = createProbe();
      const { audio } = object.game;
      const volumes = () => gains.map((gain) => gain.gain.value);
      const initial = volumes();

      object.game.settings.set("audio", { master: 0.5, effects: 0.25, music: 0.75 });
      const changed = volumes();

      return {
        initial,
        changed,
        outputExposed: "output" in audio || "output" in audio.effects || "output" in audio.music
      };

    } finally {
      context.createGain = originalCreateGain;
      destroy();
    }
  });

  expect(result).toEqual({
    initial: [1, 1, 1],
    changed: [0.5, 0.25, 0.75],
    outputExposed: false
  });
});

test("sound fades use separate gain envelopes and reset cancels a scheduled stop", async ({ page }) => {
  const scene = await createScene(page);

  const result = await scene.evaluate(({ createProbe, createLoadedSound, destroy, getAudioContext }) => {
    const { object } = createProbe();
    void object.game.audio;
    const context = getAudioContext();
    const createGain = context.createGain.bind(context);
    const createBufferSource = context.createBufferSource.bind(context);
    const ramps: { gain: number; value: number; time: number }[] = [];
    const stops: (number | undefined)[] = [];
    let gainCount = 0;

    context.createGain = () => {
      const gain = createGain();
      const index = gainCount++;
      const ramp = gain.gain.linearRampToValueAtTime.bind(gain.gain);
      gain.gain.linearRampToValueAtTime = (value, time) => {
        ramps.push({ gain: index, value, time });
        return ramp(value, time);
      };

      return gain;
    };

    context.createBufferSource = () => {
      const source = createBufferSource();
      const stop = source.stop.bind(source);
      source.stop = (time) => {
        stops.push(time);
        stop(time);
      };

      return source;
    };

    try {
      const sound = createLoadedSound({
        buffer: context.createBuffer(1, context.sampleRate, context.sampleRate),
        loop: true,
        volume: 1,
        effects: { fadeIn: { durationMs: 80 }, fadeOut: { durationMs: 120 } }
      });

      const startTime = context.currentTime;
      object.sound.play(sound);
      const stopTime = context.currentTime;
      object.sound.stop(sound);
      object.sound.reset();

      return {
        ramps: ramps.map(({ gain, value }) => [gain, value]),
        fadeInSeconds: ramps[0]!.time - startTime,
        fadeOutSeconds: ramps[1]!.time - stopTime,
        scheduledStop: stops[0] === ramps[1]!.time,
        immediateReset: stops.length === 2 && stops[1] == null
      };
    } finally {
      context.createGain = createGain;
      context.createBufferSource = createBufferSource;
      destroy();
    }
  });

  expect(result.ramps).toEqual([[1, 1], [2, 0]]);
  expect(result.fadeInSeconds).toBeCloseTo(0.08, 2);
  expect(result.fadeOutSeconds).toBeCloseTo(0.12, 2);
  expect(result.scheduledStop).toBe(true);
  expect(result.immediateReset).toBe(true);
});

test("sound buffer effects leave a supplied buffer intact", async ({ page }) => {
  const scene = await createScene(page);

  const result = await scene.evaluate(({ createLoadedSound, destroy, getAudioContext }) => {
    try {
      const buffer = getAudioContext().createBuffer(1, 8, 8000);
      const source = buffer.getChannelData(0);
      source.fill(1);
      const sound = createLoadedSound({
        buffer,
        loop: true,
        volume: 1,
        effects: { fadeEdges: { inMs: 0.5, outMs: 0.5 }, fadeOut: { durationMs: 100 } }
      });

      return {
        originalEdges: [source[0], source[7]],
        processedEdges: [sound.buffer.getChannelData(0)[0], sound.buffer.getChannelData(0)[7]],
        playbackEffects: sound.effects?.length
      };
    } finally {
      destroy();
    }
  });

  expect(result).toEqual({ originalEdges: [1, 1], processedEdges: [0, 0], playbackEffects: 1 });
});

test("sound buffer variants share a single download and decode", async ({ page }) => {
  const scene = await createScene(page);
  let requests = 0;

  await page.route("**/buffer-cache.mp3", (route) => {
    requests++;
    return route.fulfill({ body: "sound" });
  });

  const result = await scene.evaluate(async ({ destroy, getAudioContext, loadSound, loadSoundBuffer }) => {
    const context = getAudioContext();
    const decode = context.decodeAudioData;
    let decodes = 0;

    context.decodeAudioData = async () => {
      decodes++;
      const buffer = context.createBuffer(1, 8, 8000);
      buffer.getChannelData(0).fill(1);
      return buffer;
    };

    try {
      const url = "/buffer-cache.mp3";
      const options = { loop: true, volume: 1 };
      const fade = { ...options, effects: { fadeEdges: { inMs: 0.5, outMs: 0 } } };
      const [faded, raw, sameFade, fadeOut] = await Promise.all([
        loadSound(url, fade),
        loadSoundBuffer(url),
        loadSound(url, fade),
        loadSound(url, { ...options, effects: { fadeEdges: { inMs: 0, outMs: 0.5 } } })
      ]);

      const edges = (buffer: AudioBuffer) => [buffer.getChannelData(0)[0], buffer.getChannelData(0)[7]];

      return {
        decodes,
        original: edges(raw),
        fadeIn: edges(faded.buffer),
        fadeOut: edges(fadeOut.buffer),
        sharedVariant: faded.buffer === sameFade.buffer
      };
    } finally {
      context.decodeAudioData = decode;
      destroy();
    }
  });

  expect(requests).toBe(1);
  expect(result).toEqual({ decodes: 1, original: [1, 1], fadeIn: [0, 1], fadeOut: [1, 0], sharedVariant: true });
});

const fixtureUrl = "/src/engine/game-objects/game-object/tests/fixture.ts";

async function createScene(page: Page): Promise<JSHandle<fixture.LifecycleScene>> {
  await page.goto("/tests/fixture.html");

  return page.evaluateHandle(async (url) => {
    const { createLifecycleScene } = await import(url) as typeof fixture;
    return createLifecycleScene();
  }, fixtureUrl);
}
