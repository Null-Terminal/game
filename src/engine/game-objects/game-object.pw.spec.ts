import { expect, test, type JSHandle, type Page } from "@playwright/test";

import type { AnimationFactory } from "#engine/animation";
import type * as fixture from "#engine/game-objects/game-object/tests/fixture";

test("a sprite plays independently and releases its hooks on pool return", async ({ page }) => {
  const scene = await createScene(page);
  const result = await scene.evaluate(({
    canvas, createAnimatedProbe, createColorAnimation, registerAnimationHook, pool, destroy
  }) => {
    const calls: string[] = [];
    registerAnimationHook("spriteProbe", {
      play: () => () => { calls.push("start"); },
      frame: () => () => { calls.push("blue"); },
      stop: () => () => { calls.push("stop"); }
    });
    const clip = createColorAnimation({
      play: { spriteProbe: true },
      frames: { blue: { spriteProbe: true } },
      stop: { spriteProbe: true }
    }, [{ name: "translate", options: { x: 5 } }]);

    try {
      const { object, pointer } = createAnimatedProbe();
      let draws = 0;
      object.animation.play(() => ({ draw() { draws++; } }));
      const { width, height } = object;
      const sprite = object.render.sprite(clip, { once: true, effects: { scale: 3 } });
      const frame = { ctx: canvas.context, now: 1, delta: 0 };
      canvas.events.main.emit(frame);

      for (const time of [0, 100, 101, 200]) {
        sprite.advance(time);
      }
      sprite.draw(frame, 10, 10);
      const ctx = canvas.canvas.getContext("2d")!;
      const pixel = [...ctx.getImageData(26, 88, 1, 1).data];
      frame.ctx.drawFrame(clip.getSpriteFrame(1, { scale: 3 }), 0, 0);
      const expectedPixel = [...ctx.getImageData(1, 1, 1, 1).data];
      const sameSize = object.width === width && object.height === height;
      pool.delete(...pointer);
      sprite.destroy();

      return { draws, calls, pixel, expectedPixel, sameSize, finished: sprite.finished, disposed: sprite.destroyed };
    } finally {
      destroy();
      clip.image.close();
    }
  });

  expect(result.pixel).toEqual(result.expectedPixel);
  expect(result.pixel[3]).toBe(255);
  expect(result).toMatchObject({
    draws: 1, calls: ["start", "blue", "stop"],
    sameSize: true, finished: true, disposed: true
  });
});

test("finishing an older sprite leaves the latest shared loop playing across sleep", async ({ page }) => {
  const scene = await createScene(page);
  const result = await scene.evaluate(({ createProbe, createSoundAnimation, getAudioContext, destroy }) => {
    const context = getAudioContext();
    const create = context.createBufferSource.bind(context);
    let starts = 0;
    context.createBufferSource = () => {
      starts++;
      return create();
    };

    try {
      const { object } = createProbe();
      const clip = createSoundAnimation(context.createBuffer(1, 4096, context.sampleRate));
      const first = object.render.sprite(clip, { once: true });
      const second = object.render.sprite(clip);
      object.status.sleep();
      object.status.wake();
      const afterWake = starts;
      first.advance(100);
      object.status.sleep();
      object.status.wake();
      const afterFinish = starts;
      second.destroy();
      object.status.sleep();
      object.status.wake();
      return { afterWake, afterFinish, stopped: starts };
    } finally {
      context.createBufferSource = create;
      destroy();
    }
  });

  expect(result).toEqual({ afterWake: 3, afterFinish: 4, stopped: 4 });
});

test("hidden actors keep advancing without drawing during an interaction", async ({ page }) => {
  const scene = await createScene(page);
  const result = await scene.evaluate(async ({ canvas, createProbe, createColorAnimation, playInteraction, destroy }) => {
    const clip = createColorAnimation();
    try {
      const { object: owner } = createProbe();
      const { object: actor } = createProbe();
      let drawn = 0;
      let advanced = 0;
      actor.animation.play(() => ({
        draw() { drawn++; },
        advance() { advanced++; }
      }));
      const done = playInteraction(owner, actor, clip);
      for (const now of [1, 101, 201]) {
        canvas.events.main.emit({ ctx: canvas.context, now, delta: 0.1 });
      }

      const completed = await done;
      const hiddenDraws = drawn;
      canvas.events.main.emit({ ctx: canvas.context, now: 301, delta: 0.1 });
      return { completed, hiddenDraws, drawn, advanced, stopped: owner.animation.nowPlaying == null };
    } finally {
      destroy();
      clip.image.close();
    }
  });

  expect(result).toEqual({ completed: true, hiddenDraws: 0, drawn: 1, advanced: 4, stopped: true });
});

test("interaction cleanup respects replacement animations and pooled actors", async ({ page }) => {
  const scene = await createScene(page);
  const result = await scene.evaluate(async ({ createProbe, createSilentAnimation, playInteraction, pool, destroy }) => {
    try {
      const { object: owner } = createProbe();
      const { object: actor, pointer } = createProbe();
      const clip = createSilentAnimation();
      const replacement = createSilentAnimation();
      actor.status.hidden = true;
      const first = playInteraction(owner, actor, clip);
      owner.animation.play(replacement);
      const interrupted = await first;
      const preserved = actor.status.hidden && owner.animation.nowPlaying === replacement;

      actor.status.hidden = false;
      const second = playInteraction(owner, actor, clip);
      pool.delete(...pointer);
      const next = createProbe().object;
      const reset = !next.status.hidden;
      next.status.hidden = true;
      const completed = await second;
      return {
        interrupted, preserved, completed, reset, reused: next === actor, hidden: next.status.hidden,
        restored: owner.animation.nowPlaying === replacement
      };
    } finally {
      destroy();
    }
  });

  expect(result).toEqual({
    interrupted: false, preserved: true, completed: false, reset: true, reused: true, hidden: true, restored: true
  });
});

test("stopping an animation cancels it once and detaches drawing", async ({ page }) => {
  const scene = await createScene(page);

  const result = await scene.evaluate(async ({ canvas, createProbe, destroy }) => {
    try {
      const { object } = createProbe({});
      let draws = 0;
      let stops = 0;
      const done = object.animation.playOnce(() => ({
        draw() { draws++; },
        destroy() { stops++; }
      }));

      canvas.events.main.emit({ ctx: canvas.context, now: 1, delta: 0.01 });
      object.animation.stop();
      object.animation.stop();
      canvas.events.main.emit({ ctx: canvas.context, now: 101, delta: 0.01 });

      return { draws, stops, completed: await done, playing: object.animation.nowPlaying };
    } finally {
      destroy();
    }
  });

  expect(result).toEqual({ draws: 1, stops: 1, completed: false, playing: null });
});

test("stop keeps subscribers and pool reuse resets the same animation controller", async ({ page }) => {
  const scene = await createScene(page);

  const result = await scene.evaluate(async ({ createAnimatedProbe, pool, destroy }) => {
    try {
      const { object, pointer } = createAnimatedProbe();
      const { animation } = object;
      const event = animation.events.test;
      const calls: string[] = [];
      event.on((id) => calls.push(id));
      animation.play(() => ({ draw() {}, destroy() { calls.push("first"); } }));
      animation.stop();
      event.emit("still subscribed");

      const done = animation.playOnce(() => ({ draw() {}, destroy() { calls.push("second"); } }));
      pool.delete(...pointer);
      const next = createAnimatedProbe().object;
      next.animation.play(next.animations.test);

      return {
        calls,
        completed: await done,
        reused: next.animation === animation,
        destroyed: animation.destroyed,
        listeners: event.size,
        playing: next.animation.nowPlaying === next.animations.test
      };
    } finally {
      destroy();
    }
  });

  expect(result).toEqual({
    calls: ["first", "still subscribed", "second"],
    completed: false,
    reused: true,
    destroyed: false,
    listeners: 0,
    playing: true
  });
});

test("a failed playback destructor cannot leak state into the next pool user", async ({ page }) => {
  const scene = await createScene(page);

  const result = await scene.evaluate(async ({ canvas, createAnimatedProbe, pool, destroy }) => {
    try {
      const { object, pointer } = createAnimatedProbe();
      const { animation } = object;
      const calls: string[] = [];
      let finishOld!: () => void;
      animation.events.test.on(() => calls.push("stale listener"));
      const previous = animation.playOnce((_go, finish) => {
        finishOld = finish;
        return {
          draw() { calls.push("stale frame"); },
          destroy() { throw new Error("cleanup failed"); }
        };
      });

      try {
        pool.delete(...pointer);
      } catch (error) {
        calls.push((error as Error).message);
      }

      const next = createAnimatedProbe().object;
      const current = next.animation.playOnce(() => ({
        draw() { calls.push("new frame"); },
        destroy() { calls.push("new cleanup"); }
      }));

      finishOld();
      next.animation.events.test.emit("test");
      canvas.events.main.emit({ ctx: canvas.context, now: 1, delta: 0.01 });
      next.animation.stop();
      return { reused: next === object, calls, results: await Promise.all([previous, current]) };
    } finally {
      destroy();
    }
  });

  expect(result).toEqual({
    reused: true,
    calls: ["cleanup failed", "new frame", "new cleanup"],
    results: [false, false]
  });
});

test("replacing playback respects a newer animation started by its destructor", async ({ page }) => {
  const scene = await createScene(page);
  const calls = await scene.evaluate(async ({ createProbe, destroy }) => {
    try {
      const { animation } = createProbe().object;
      const calls: string[] = [];
      animation.play(() => ({
        draw() {},
        destroy() {
          animation.play(() => ({ draw() {}, destroy() { calls.push("new cleanup"); } }));
        }
      }));

      const interrupted = animation.playOnce(() => {
        calls.push("superseded start");
        return { draw() {} };
      });

      animation.stop();

      if (!(await interrupted)) {
        calls.push("interrupted");
      }
      return calls;
    } finally {
      destroy();
    }
  });

  expect(calls).toEqual(["new cleanup", "interrupted"]);
});

test("destroying an unused object does not create its animation controller", async ({ page }) => {
  const scene = await createScene(page);

  const reads = await scene.evaluate(({ createProbe, pool, destroy }) => {
    const { object, pointer } = createProbe();
    let count = 0;
    Object.defineProperty(object, "animation", {
      get() {
        count++;
        return undefined;
      }
    });

    try {
      pool.delete(...pointer);
      return count;
    } finally {
      Reflect.deleteProperty(object, "animation");
      destroy();
    }
  });

  expect(reads).toBe(0);
});

test("a failing stop hook does not skip the remaining destructors", async ({ page }) => {
  const scene = await createScene(page);

  const result = await scene.evaluate(async ({ createProbe, createColorAnimation, registerAnimationHook, destroy }) => {
    const { object } = createProbe();
    const calls: string[] = [];
    registerAnimationHook("failStop", {
      stop: () => () => {
        calls.push("failed");
        throw new Error("stop failed");
      }
    });
    registerAnimationHook("recordStop", {
      stop: () => () => { calls.push("last"); }
    });
    const bitmap = createColorAnimation({ stop: { failStop: true, recordStop: true } });

    try {
      const done = object.animation.playOnce(bitmap);
      try {
        object.animation.stop();
      } catch (error) {
        calls.push((error as Error).message);
      }
      object.animation.stop();
      return { calls, completed: await done };
    } finally {
      destroy();
      bitmap.image.close();
    }
  });

  expect(result).toEqual({ calls: ["failed", "last", "stop failed"], completed: false });
});

test("a failed start releases the instance and leaves the controller usable", async ({ page }) => {
  const scene = await createScene(page);

  const result = await scene.evaluate(async ({ createProbe, destroy }) => {
    const { object } = createProbe();
    const { render } = object;
    const { setDrawHook } = render;
    let stops = 0;
    let message = "";

    try {
      render.setDrawHook = () => { throw new Error("render failed"); };
      try {
        await object.animation.playOnce(() => ({ draw() {}, destroy() { stops++; } }));
      } catch (error) {
        message = (error as Error).message;
      } finally {
        render.setDrawHook = setDrawHook;
      }

      const stopped = object.animation.nowPlaying == null;
      object.animation.play(() => ({ draw() {} }));
      return { message, stops, stopped, restarted: object.animation.nowPlaying != null };
    } finally {
      destroy();
    }
  });

  expect(result).toEqual({ message: "render failed", stops: 1, stopped: true, restarted: true });
});

test("decorated bitmaps preserve their source, hooks and final frame", async ({ page }) => {
  const scene = await createScene(page);
  const result = await scene.evaluate(async ({
    canvas, createAnimatedProbe, createColorAnimation, destroy, decorators, registerAnimationHook
  }) => {
    const calls: string[] = [];
    registerAnimationHook("probe", {
      frame: () => () => { calls.push("blue"); }
    });
    const bitmap = createColorAnimation({ frames: { blue: { probe: true } } }, [
      { name: "translateTo", options: { x: 10, duration: 200 } }
    ]);

    bitmap.name = "test";
    try {
      const { object } = createAnimatedProbe();
      object.x = -10;
      object.y = 10;
      const { animation } = object;
      animation.events.test.on((id) => calls.push(id));
      const shifted = decorators.translate(bitmap, { x: 20 });
      const entry = decorators.clip(shifted, { bottom: 10 });
      const done = animation.playOnce(entry);

      for (const now of [1, 101, 201, 301]) {
        animation.ensurePlayingOnce(entry);
        canvas.events.main.emit({ ctx: canvas.context, now, delta: 0.1 });
      }

      const pixel = [...canvas.canvas.getContext("2d")!.getImageData(20, 89, 1, 1).data];
      return {
        calls, pixel, same: animation.nowPlaying === entry && animation.source === bitmap,
        geometry: [object.x, object.y, object.width, object.height], completed: await done
      };
    } finally {
      destroy();
      bitmap.image.close();
    }
  });

  expect(result).toEqual({
    calls: ["red", "red", "blue", "blue"], pixel: [0, 0, 255, 255],
    same: true, geometry: [-10, 10, 1, 1], completed: true
  });
});

test("the same procedural factory can finish a single pass or keep looping", async ({ page }) => {
  const scene = await createScene(page);
  const result = await scene.evaluate(async ({ canvas, createProbe, destroy }) => {
    const { object } = createProbe();
    const { animation } = object;
    let advances = 0;
    const source: AnimationFactory = (_, finish) => ({
      draw() {},
      advance() {
        advances++;
        finish();
      }
    });

    try {
      const tick = (now: number) => canvas.events.main.emit({ ctx: canvas.context, now, delta: 0.1 });
      animation.play(source);
      tick(1);
      tick(101);
      const looping = animation.looping === source && !animation.finished;
      const loopAdvances = advances;

      const done = animation.playOnce(source);
      tick(201);
      tick(301);
      return { looping, loopAdvances, advances, completed: await done };
    } finally {
      destroy();
    }
  });

  expect(result).toEqual({ looping: true, loopAdvances: 2, advances: 3, completed: true });
});

test("replacing a decorated animation releases scattered sprites while the owner stays alive", async ({ page }) => {
  const scene = await createScene(page);
  const result = await scene.evaluate(({ canvas, createProbe, createColorAnimation, decorators, destroy }) => {
    const calls: string[] = [];
    const clip = createColorAnimation();

    try {
      const { object } = createProbe({ bbox: [0, 0, 40, 20] });
      const sprite = decorators.decorate(clip, (_, draw, onDestroy) => {
        calls.push("start");
        onDestroy(() => calls.push("stop"));
        return draw;
      });

      const layer = decorators.scatter(() => ({ draw() {} }), sprite, {
        spacing: 20,
        pauseMs: { min: 0, max: 0 }
      });

      const animation = decorators.decorate(layer, (_, draw, onDestroy) => {
        onDestroy(() => calls.push("outer"));
        return draw;
      });

      object.animation.play(animation);
      canvas.events.main.emit({ ctx: canvas.context, now: 1, delta: 0 });
      object.animation.play(() => ({ draw() {} }));

      return { calls: [...calls], alive: !object.destroyed };
    } finally {
      destroy();
      clip.image.close();
    }
  });

  expect(result).toEqual({ calls: ["start", "start", "outer", "stop", "stop"], alive: true });
});

test("procedural decorators compose once, restore the context and preserve finish", async ({ page }) => {
  const scene = await createScene(page);
  const result = await scene.evaluate(async ({ canvas, createProbe, destroy, decorators }) => {
    const { object } = createProbe();
    const calls: string[] = [];
    const source = (_go: unknown, finish: () => void) => ({
      draw() {
        const transform = canvas.canvas.getContext("2d")!.getTransform();
        calls.push(transform.b === 1 && transform.c === -1 ? "rotated" : "unrotated");
      },
      advance() { finish(); },
      destroy() { calls.push("destroy"); }
    });

    try {
      const inner = decorators.decorate(source, (_, draw) => {
        calls.push("setup");
        return (frame) => {
          calls.push("inner");
          draw(frame);
        };
      });

      const rotated = decorators.rotate(inner, { angle: Math.PI / 2 });
      const outer = decorators.decorate(rotated, (_, draw) => (frame) => {
        calls.push("outer");
        draw(frame);
      });

      const done = object.animation.playOnce(outer);
      for (const now of [1, 2]) {
        canvas.events.main.emit({ ctx: canvas.context, now, delta: 0.01 });
      }
      object.animation.stop();
      return { calls, completed: await done, restored: canvas.canvas.getContext("2d")!.getTransform().isIdentity };
    } finally {
      destroy();
    }
  });

  expect(result).toEqual({
    calls: ["setup", "outer", "inner", "rotated", "outer", "inner", "rotated", "destroy"],
    completed: true, restored: true
  });
});

test("ensurePlaying preserves a pending animation and its final frame", async ({ page }) => {
  const scene = await createScene(page);

  const result = await scene.evaluate(async ({ canvas, createProbe, createColorAnimation, destroy }) => {
    try {
      const { object } = createProbe({});
      const animation = createColorAnimation();
      const done = object.animation.playOnce(animation);

      for (const now of [1, 101, 201, 301]) {
        object.animation.ensurePlaying(animation);
        canvas.events.main.emit({ ctx: canvas.context, now, delta: 0.01 });
      }

      object.animation.play(() => ({ draw() {} }));
      return await done;
    } finally {
      destroy();
    }
  });

  expect(result).toBe(true);
});

test("ensurePlayingOnce holds the last frame and resets on replacement and pool reuse", async ({ page }) => {
  const scene = await createScene(page);

  const result = await scene.evaluate(({ canvas, pool, createProbe, createColorAnimation, destroy }) => {
    try {
      const { object, pointer } = createProbe({});
      const bitmap = createColorAnimation();
      const { animation } = object;
      animation.play(bitmap);
      const states = [];
      for (const now of [1, 501, 1001, 1501]) {
        animation.ensurePlayingOnce(bitmap);
        canvas.events.main.emit({ ctx: canvas.context, now, delta: 0.5 });
        states.push(animation.finished);
      }

      animation.play(bitmap);
      states.push(animation.finished);
      animation.ensurePlayingOnce(bitmap);
      for (const now of [2001, 2501, 3001]) {
        canvas.events.main.emit({ ctx: canvas.context, now, delta: 0.5 });
      }
      states.push(animation.finished);
      pool.delete(...pointer);
      const next = createProbe({}).object;
      states.push(next.animation.finished);
      return { states, reused: next === object };
    } finally {
      destroy();
    }
  });

  expect(result).toEqual({ states: [false, false, true, true, false, true, false], reused: true });
});

test("playOnce holds the final bitmap and settles interrupted playbacks", async ({ page }) => {
  const scene = await createScene(page);

  const result = await scene.evaluate(async ({ canvas, pool, createProbe, createColorAnimation, destroy }) => {
    try {
      const { object, pointer } = createProbe({ x: 10, y: 10 });
      const animation = createColorAnimation();
      const tick = (now: number) => canvas.events.main.emit({ ctx: canvas.context, now, delta: 0.01 });
      const bitmap = object.animation.playOnce(animation);
      tick(1);
      tick(101);
      tick(201);
      tick(301);
      const pixel = [...canvas.canvas.getContext("2d")!.getImageData(10, 89, 1, 1).data];

      const interrupted = object.animation.playOnce(animation);
      const times: number[] = [];
      const procedural = object.animation.playOnce((_go, finish) => ({
        draw({ elapsed }) {
          times.push(elapsed);
          if (elapsed >= 100) {
            finish();
          }
        }
      }));

      tick(401);
      tick(501);
      tick(601);
      const replaced = object.animation.playOnce(() => ({ draw() {} }));
      object.animation.play(animation);
      const discarded = object.animation.playOnce(animation);
      pool.delete(...pointer);

      return { pixel, times, results: await Promise.all([bitmap, interrupted, procedural, replaced, discarded]) };
    } finally {
      destroy();
    }
  });

  expect(result).toEqual({
    pixel: [0, 0, 255, 255],
    times: [0, 100, 100],
    results: [true, false, true, false, false]
  });
});

test("playOnce accepts synchronous completion and ignores duplicate finish calls", async ({ page }) => {
  const scene = await createScene(page);

  const result = await scene.evaluate(async ({ canvas, createProbe, destroy }) => {
    try {
      const { animation } = createProbe().object;
      const times: number[] = [];
      const done = animation.playOnce((_go, finish) => {
        finish();
        return {
          draw({ elapsed }) {
            times.push(elapsed);
            finish();
          },
          advance() { times.push(-1); }
        };
      });

      for (const now of [1, 101]) {
        canvas.events.main.emit({ ctx: canvas.context, now, delta: 0.01 });
      }

      animation.stop();
      return { times, completed: await done };
    } finally {
      destroy();
    }
  });

  expect(result).toEqual({ times: [0, 0], completed: true });
});

test("playOnce stops looping audio when a culled bitmap finishes", async ({ page }) => {
  const scene = await createScene(page);

  const result = await scene.evaluate(async ({ canvas, createProbe, createSoundAnimation, getAudioContext, destroy }) => {
    try {
      const { object } = createProbe({ x: 1000, y: 10 });
      const context = getAudioContext();
      const animation = createSoundAnimation(context.createBuffer(1, 4096, context.sampleRate));
      const stop = object.sound.stop.bind(object.sound);
      let stops = 0;
      object.sound.stop = (sound) => {
        stops++;
        stop(sound);
      };

      const done = object.animation.playOnce(animation);
      const before = stops;
      for (const now of [1, 101, 201]) {
        canvas.events.main.emit({ ctx: canvas.context, now, delta: 0.01 });
      }

      const held = object.animation.nowPlaying === animation;
      object.animation.stop();
      const completedStops = stops - before;

      const interrupted = object.animation.playOnce(animation);
      const beforeStop = stops;
      object.animation.stop();

      return { finished: await done, held, completedStops, interrupted: await interrupted, cancelledStops: stops - beforeStop };
    } finally {
      destroy();
    }
  });

  expect(result).toEqual({ finished: true, held: true, completedStops: 1, interrupted: false, cancelledStops: 1 });
});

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
      object.animation.play(function still() {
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

    object.animation.play(function first() {
      return { draw() {} };
    });

    const ctx = canvas.context;
    canvas.events.main.emit({ ctx, now: 1, delta: 0 });

    object.animation.play(function second() {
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
    object.animation.play(animation);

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
      play: (_animation, value) => (owner) => {
        events.push(value, owner.width, owner.height);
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
    object.animation.play(animation);

    try {
      const ctx = canvas.context;
      for (const now of [1, 51, 101, 102, 152, 201, 202]) {
        canvas.events.main.emit({ ctx, now, delta: 0 });
      }

      object.animation.play(() => ({ draw() {} }));
      canvas.events.main.emit({ ctx, now: 203, delta: 0 });
      return events;
    } finally {
      destroy();
      animation.image.close();
    }
  });

  expect(result).toEqual(["play", 1, 1, "red", "blue", "red", "cleanup", "stop"]);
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

    object.animation.play(() => ({ draw() {} }));
    object.animation.play(() => ({ draw() {} }));

    const subscribed = canvas.events.main.size;

    const ctx = canvas.context;
    canvas.events.main.emit({ ctx, now: 1, delta: 0.016 });

    object.destroy();

    const result = {
      subscribed,
      ticks,
      remaining: canvas.events.main.size,
      playing: object.animation.nowPlaying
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

    object.animation.play(() => ({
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

    object.animation.play(() => ({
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

test("suspension respects a paused route and resets on pool reuse", async ({ page }) => {
  const scene = await createScene(page);
  const result = await scene.evaluate(({ createProbe, pool, tick, destroy }) => {
    try {
      const { object, pointer } = createProbe({ x: 0, y: 0 });
      const { status, movement } = object;
      status.suspend();
      movement.follow({ at: (time) => [time * 10, 0] });
      tick(1, 1000);
      const suspendedX = object.x;
      movement.pause();
      status.resume();
      tick(1, 2000);
      const pausedX = object.x;
      movement.resume();
      tick(1, 3000);
      const resumedX = object.x;
      status.suspend();
      pool.delete(...pointer);
      const next = createProbe().object;
      return {
        suspendedX, pausedX, resumedX, reused: next === object,
        suspended: next.status.suspended, listeners: next.status.events.suspendChange.size
      };
    } finally {
      destroy();
    }
  });

  expect(result).toEqual({ suspendedX: 0, pausedX: 0, resumedX: 10, reused: true, suspended: false, listeners: 0 });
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

      object.status.suspend();
      object.status.resume();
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

      object.animation.play(animation);
      const first = counts();
      const baseVolume = Number(gains[0]!.gain.value.toFixed(2));

      object.sound.volume = 0.5;
      const adjustedVolume = Number(gains[0]!.gain.value.toFixed(2));

      object.animation.ensurePlaying(animation);
      const ensured = counts();

      object.animation.play(animation);
      const restarted = counts();

      const manual = { buffer, loop: true, volume: 0.2 };
      object.sound.play(manual);
      object.sound.ensurePlaying(manual);
      const manualEnsured = counts();

      object.animation.play(silent);
      const silentAnimation = counts();

      const proceduralSounds = {
        default: { buffer, loop: true, volume: 0.6 },
        cue: { buffer, loop: false, volume: 0.8 }
      };

      object.animation.play(() => ({ draw() {}, sounds: proceduralSounds }));
      const proceduralDefault = counts();

      object.sound.play(proceduralSounds.cue);
      object.animation.play(silent);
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
    const ramps: { gain: number; value: number; start: number; end: number }[] = [];
    const stops: (number | undefined)[] = [];
    let gainCount = 0;

    context.createGain = () => {
      const gain = createGain();
      const index = gainCount++;
      const set = gain.gain.setValueAtTime.bind(gain.gain);
      const ramp = gain.gain.linearRampToValueAtTime.bind(gain.gain);
      let start = NaN;

      // Измеряем длительность по расписанию Web Audio, чтобы не учитывать время создания узлов
      gain.gain.setValueAtTime = (value, time) => {
        start = time;
        return set(value, time);
      };

      gain.gain.linearRampToValueAtTime = (value, end) => {
        ramps.push({ gain: index, value, start, end });
        return ramp(value, end);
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

      object.sound.play(sound);
      object.sound.stop(sound);
      object.sound.reset();

      return {
        ramps: ramps.map(({ gain, value }) => [gain, value]),
        fadeInSeconds: ramps[0]!.end - ramps[0]!.start,
        fadeOutSeconds: ramps[1]!.end - ramps[1]!.start,
        scheduledStop: stops[0] === ramps[1]!.end,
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
