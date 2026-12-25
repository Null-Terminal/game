import { expect, test } from "@playwright/test";

import type * as audio from "#engine/audio";
import type * as fixture from "#engine/game/tests/arena-fixture";

test("music fades out before starting a different track", async ({ page }) => {
  await page.goto("/tests/fixture.html");

  const result = await page.evaluate(async ({ audioUrl, fixtureUrl }) => {
    const { getAudioContext, loadSoundBuffer } = await import(audioUrl) as typeof audio;
    const { createArenaScene } = await import(fixtureUrl) as typeof fixture;
    const { game, createWorld, destroy } = createArenaScene();
    await game.loadLevel(async () => createWorld());
    const { music } = game.audio;
    const context = getAudioContext();
    const url = "/sounds/terminal-press.mp3";
    const nextUrl = "/sounds/music-empty-city.mp3";
    const [firstBuffer] = await Promise.all([loadSoundBuffer(url), loadSoundBuffer(nextUrl)]);

    const ramps: { value: number; time: number }[] = [];
    const started = Promise.withResolvers<number>();
    const nextStarted = Promise.withResolvers<number>();
    let stopTime = 0;
    let lastGain: GainNode | undefined;
    const createGain = context.createGain.bind(context);
    const createSource = context.createBufferSource.bind(context);

    context.createGain = () => {
      const gain = createGain();
      lastGain = gain;
      const ramp = gain.gain.linearRampToValueAtTime.bind(gain.gain);
      gain.gain.linearRampToValueAtTime = (value, time) => {
        ramps.push({ value, time });
        return ramp(value, time);
      };
      return gain;
    };

    context.createBufferSource = () => {
      const source = createSource();
      const start = source.start.bind(source);
      const stop = source.stop.bind(source);
      source.start = (when = 0, offset) => {
        start(when, offset);
        (source.buffer === firstBuffer ? started : nextStarted).resolve(when);
      };
      source.stop = (when = 0) => {
        stopTime = when;
        stop(when);
      };
      return source;
    };

    try {
      music.play({
        url,
        volume: 0.4,
        effects: { fadeIn: { durationMs: 80 }, fadeOut: { durationMs: 120 } }
      });

      const startTime = await started.promise;
      const beforeStop = context.currentTime;
      music.play({ url: nextUrl });
      const nextStartTime = await nextStarted.promise;

      return {
        fadeInTo: ramps[0]?.value,
        fadeInSeconds: (ramps[0]?.time ?? 0) - startTime,
        fadeOutTo: ramps[1]?.value,
        stopDelay: stopTime - beforeStop,
        stopsAtFadeEnd: stopTime === ramps[1]?.time,
        startsAfterFade: nextStartTime >= stopTime,
        defaultVolume: lastGain?.gain.value
      };
    } finally {
      context.createGain = createGain;
      context.createBufferSource = createSource;
      destroy();
    }
  }, {
    audioUrl: "/src/engine/audio.ts",
    fixtureUrl: "/src/engine/game/tests/arena-fixture.ts"
  });

  expect(result.fadeInTo).toBe(1);
  expect(result.fadeInSeconds).toBeCloseTo(0.08, 2);
  expect(result.fadeOutTo).toBe(0);
  expect(result.stopDelay).toBeCloseTo(0.12, 2);
  expect(result.stopsAtFadeEnd).toBe(true);
  expect(result.startsAfterFade).toBe(true);
  expect(result.defaultVolume).toBe(1);
});

test("music resumes at the position saved when the game paused", async ({ page }) => {
  await page.goto("/tests/fixture.html");

  const offsets = await page.evaluate(async ({ audioUrl, fixtureUrl }) => {
    const { getAudioContext, loadSoundBuffer } = await import(audioUrl) as typeof audio;
    const { createArenaScene } = await import(fixtureUrl) as typeof fixture;
    const { game, createWorld, destroy } = createArenaScene();
    await game.loadLevel(async () => createWorld());

    const { music } = game.audio;
    const context = getAudioContext();
    const url = "/sounds/music-empty-city.mp3";
    await loadSoundBuffer(url);

    const starts: number[] = [];
    const firstStarted = Promise.withResolvers<void>();
    const createSource = context.createBufferSource.bind(context);
    let time = 0;

    Object.defineProperty(context, "currentTime", { configurable: true, get: () => time });

    context.createBufferSource = () => {
      const source = createSource();
      const start = source.start.bind(source);
      source.start = (when, offset = 0) => {
        start(when, offset);
        starts.push(offset);
        firstStarted.resolve();
      };
      return source;
    };

    try {
      music.play({ url, volume: 0.4 });
      await firstStarted.promise;

      time += 0.25;
      game.status.pause();
      time += 0.5;
      game.status.resume();

      return starts;

    } finally {
      context.createBufferSource = createSource;
      Reflect.deleteProperty(context, "currentTime");
      destroy();
    }
  }, {
    audioUrl: "/src/engine/audio.ts",
    fixtureUrl: "/src/engine/game/tests/arena-fixture.ts"
  });

  expect(offsets).toEqual([0, 0.25]);
});
