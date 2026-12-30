import { expect, test } from "@playwright/test";

import type * as engineInput from "#engine/input";

import type * as interactionFixture from "#game/tests/fixture";
import type * as platformFixture from "#game/platforms/tests/moving-platform";
import type * as projectSettings from "#game/settings";

type TestWindow = Window & { fakeGamepadButtons?: { pressed: boolean }[] };

test("Game owns the same input used by the player and destroys it", async ({ page }) => {
  await page.goto("/tests/fixture.html");

  const result = await page.evaluate(async () => {
    const fixtureUrl = "/src/game/tests/fixture.ts";
    const { createInteractionScene } = await import(fixtureUrl) as typeof interactionFixture;
    const scene = await createInteractionScene();
    const { input } = scene.game;
    const shared = scene.player.input === input;

    scene.destroy();
    return { shared, destroyed: input.destroyed };
  });

  expect(result).toEqual({ shared: true, destroyed: true });
});

test("preferred gamepad falls back while missing and returns when reconnected", async ({ page }) => {
  await page.goto("/tests/fixture.html");

  const selected = await page.evaluate(async () => {
    const modulePath = "/src/engine/input.ts";
    const { GamepadInput } = await import(modulePath) as typeof engineInput;
    const first = { id: "first", connected: true, mapping: "" };
    const second = { id: "second", connected: false, mapping: "standard" };

    Object.defineProperty(navigator, "getGamepads", {
      configurable: true,
      value: () => [first, second]
    });

    GamepadInput.setPreferredId("second");
    const whileMissing = GamepadInput.getGamepad()?.id;
    second.connected = true;
    const afterReconnect = GamepadInput.getGamepad()?.id;
    second.connected = false;
    const afterDisconnect = GamepadInput.getGamepad()?.id;
    first.connected = false;
    const withNone = GamepadInput.getGamepad()?.id ?? null;
    first.connected = true;
    second.connected = true;
    const restored = GamepadInput.getGamepad()?.id;

    return { whileMissing, afterReconnect, afterDisconnect, withNone, restored };
  });

  expect(selected).toEqual({
    whileMissing: "first",
    afterReconnect: "second",
    afterDisconnect: "first",
    withNone: null,
    restored: "second"
  });
});

test("input keeps a snapshot of keyboard and gamepad bindings", async ({ page }) => {
  await page.goto("/tests/fixture.html");

  const result = await page.evaluate(async () => {
    const modulePath = "/src/engine/input.ts";
    const { Input } = await import(modulePath) as typeof engineInput;
    const keyboard = new Map<string, "left" | "jump">([["KeyA", "left"]]);
    const gamepadKey = { button: 3 };
    const gamepad = new Map<engineInput.GamepadBinding, "left" | "jump">([[gamepadKey, "jump"]]);
    const input = new Input(["left", "jump"] as const, { keyboard, gamepad });

    keyboard.set("KeyA", "jump");
    gamepadKey.button = 5;
    gamepad.clear();

    window.dispatchEvent(new KeyboardEvent("keydown", { code: "KeyA" }));
    const keyboardSnapshot = input.held.has("left") && !input.held.has("jump");
    window.dispatchEvent(new KeyboardEvent("keyup", { code: "KeyA" }));

    const buttons = Array.from({ length: 6 }, () => ({ pressed: false }));
    Object.defineProperty(navigator, "getGamepads", {
      configurable: true,
      value: () => [{ connected: true, mapping: "", buttons, axes: [] }]
    });

    buttons[3]!.pressed = true;
    await new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
    const gamepadSnapshot = input.held.has("jump");

    input.destroy();
    return { keyboardSnapshot, gamepadSnapshot };
  });

  expect(result).toEqual({ keyboardSnapshot: true, gamepadSnapshot: true });
});

test("keyboard, touch, and gamepad sources share actions without releasing each other", async ({ page }) => {
  await page.goto("/tests/fixture.html");

  const fixtureUrl = "/src/game/tests/fixture.ts";
  const scene = await page.evaluateHandle(async (url) => {
    const { createInteractionScene } = await import(url) as typeof interactionFixture;
    return createInteractionScene();
  }, fixtureUrl);

  const result = await scene.evaluate(async ({ player, destroy }) => {
    const { input } = player;
    const nextFrame = async () => {
      await new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
    };

    input.press("touch:1", "right");
    window.dispatchEvent(new KeyboardEvent("keydown", { code: "ArrowRight" }));
    input.release("touch:1");
    const keyboardStillHeld = player.actions.has("right");

    window.dispatchEvent(new KeyboardEvent("keyup", { code: "ArrowRight" }));
    const released = !player.actions.has("right");

    const buttons = Array.from({ length: 16 }, () => ({ value: 0, pressed: false }));
    const axes = [0, 0];
    Object.defineProperty(navigator, "getGamepads", {
      configurable: true,
      value: () => [{ connected: true, mapping: "standard", buttons, axes }]
    });

    buttons[0]!.value = 1;
    await nextFrame();
    const jumpPress = input.consumePress("jump") && !input.consumePress("jump");

    buttons[2]!.pressed = true;
    await nextFrame();
    const pressedFlagWorks = input.consumePress("use");

    player.game.status.pause();
    player.game.status.resume();
    await nextFrame();
    const heldButtonIgnoredAfterResume = !player.actions.has("jump");

    buttons[0]!.value = 0;
    await nextFrame();
    buttons[0]!.value = 1;
    await nextFrame();
    const newPressWorks = input.consumePress("jump");

    axes[0] = -0.7;
    await nextFrame();
    const stickMovesLeft = player.actions.has("left");

    destroy();
    return { keyboardStillHeld, released, jumpPress, pressedFlagWorks, heldButtonIgnoredAfterResume, newPressWorks, stickMovesLeft };
  });

  expect(result).toEqual({
    keyboardStillHeld: true,
    released: true,
    jumpPress: true,
    pressedFlagWorks: true,
    heldButtonIgnoredAfterResume: true,
    newPressWorks: true,
    stickMovesLeft: true
  });
});

test("a quick press reaches the next game update and expires after it", async ({ page }) => {
  await page.goto("/tests/fixture.html");

  const result = await page.evaluate(async () => {
    const fixtureUrl = "/src/game/tests/fixture.ts";
    const { createInteractionScene } = await import(fixtureUrl) as typeof interactionFixture;
    const { player, canvas, destroy } = await createInteractionScene();
    const { input } = player;

    input.press("test:jump", "jump");
    input.release("test:jump");

    const releasedBeforeUpdate = !input.held.has("jump");
    const quickPressReceived = input.consumePress("jump") && !input.consumePress("jump");

    input.press("test:use", "use");
    input.release("test:use");

    const frame = { ctx: canvas.context, delta: 0, now: 0 };
    canvas.events.ui.emit(frame);

    const expiredAfterUpdate = !input.consumePress("use");

    destroy();
    return { releasedBeforeUpdate, quickPressReceived, expiredAfterUpdate };
  });

  expect(result).toEqual({ releasedBeforeUpdate: true, quickPressReceived: true, expiredAfterUpdate: true });
});

test("jump pressed just before landing is buffered briefly", async ({ page }) => {
  await page.goto("/tests/fixture.html");

  const result = await page.evaluate(async () => {
    const fixtureUrl = "/src/game/platforms/tests/moving-platform.ts";
    const { createMovingPlatformScene } = await import(fixtureUrl) as typeof platformFixture;
    const { player, step, destroy } = await createMovingPlatformScene({ platformSpeed: 0, jetpack: false });
    const delta = 1 / 60;

    player.stats.onGround = false;
    player.input.press("test:jump", "jump");
    player.input.release("test:jump");
    step(delta, 1000 * delta);

    player.stats.onGround = true;
    step(delta, 2000 * delta);
    const jumped = player.stats.vy > 0;

    destroy();
    return jumped;
  });

  expect(result).toBe(true);
});

test("Shift and jump from a standstill produce a steerable short thrust pulse", async ({ page }) => {
  await page.goto("/tests/fixture.html");

  const result = await page.evaluate(async () => {
    const fixtureUrl = "/src/game/platforms/tests/moving-platform.ts";
    const { createMovingPlatformScene } = await import(fixtureUrl) as typeof platformFixture;
    const { player, step, destroy } = await createMovingPlatformScene({
      platformSpeed: 0, platformWidth: 1200, playerY: 250, jetpack: false
    });

    const turnSound = player.animations.jump.sounds["turnThrust"];
    const playSound = player.sound.play.bind(player.sound);
    let turnsHeard = 0;
    player.sound.play = (sound) => {
      if (sound === turnSound) {
        turnsHeard++;
      }

      return playSound(sound);
    };

    const delta = 1 / 60;
    let now = 0;
    const tick = () => {
      now += delta * 1000;
      step(delta, now);
      return {
        vx: player.stats.vx, vy: player.stats.vy, fuel: player.stats.fuel, facingLeft: !!player.effects.flipX,
        thrust: player.isJetpackThrustActive, flame: player.isJetpackFlameVisible,
        flying: player.stats.usingJetpack, animation: player.animation.nowPlaying?.name
      };
    };

    try {
      player.x = 600;
      tick();
      player.effects.flipX = true;
      player.input.press("test:shift", "sprint");
      player.input.press("test:jump", "jump");
      const launched = tick();
      player.input.release("test:jump");
      player.input.press("test:right", "right");
      const turnedUnderThrust = tick();
      player.input.release("test:right");
      const coasting = Array.from({ length: 10 }, tick).at(-1);
      player.input.press("test:left", "left");
      const turnedWithoutThrust = tick();
      const afterTurnFlash = Array.from({ length: 6 }, tick).at(-1);
      return { launched, turnedUnderThrust, coasting, turnedWithoutThrust, afterTurnFlash, turnsHeard };
    } finally {
      destroy();
    }
  });

  expect(result.launched).toMatchObject({ vx: -600, fuel: 998.6, flame: true, flying: false, animation: "flyForward" });
  expect(result.launched.vy).toBeGreaterThan(1000);
  expect(result.turnedUnderThrust).toMatchObject({ vx: 600, facingLeft: false, fuel: 998.6, flame: true });
  expect(result.coasting).toMatchObject({ vx: 600, fuel: 998.6, flame: false, flying: false, animation: "jump" });
  expect(result.turnedWithoutThrust).toMatchObject({
    vx: -600, facingLeft: true, fuel: 998.6, thrust: false, flame: true, animation: "jump"
  });
  expect(result.afterTurnFlash).toMatchObject({
    vx: -600, fuel: 998.6, thrust: false, flame: false, animation: "jump"
  });
  expect(result.turnsHeard).toBe(2);
});

test("turning during a normal jump flashes and plays the turn sound without thrust", async ({ page }) => {
  await page.goto("/tests/fixture.html");

  const result = await page.evaluate(async () => {
    const fixtureUrl = "/src/game/platforms/tests/moving-platform.ts";
    const { createMovingPlatformScene } = await import(fixtureUrl) as typeof platformFixture;
    const { player, step, destroy } = await createMovingPlatformScene({
      platformSpeed: 0, platformWidth: 1200, playerY: 250, jetpack: false
    });

    const turnSound = player.animations.jump.sounds["turnThrust"];
    const playSound = player.sound.play.bind(player.sound);
    let turnsHeard = 0;
    player.sound.play = (sound) => {
      if (sound === turnSound) {
        turnsHeard++;
      }

      return playSound(sound);
    };

    let frame = 0;
    const tick = () => {
      step(1 / 60, ++frame * 1000 / 60);
      return {
        speed: player.stats.vx, fuel: player.stats.fuel, animation: player.animation.nowPlaying?.name,
        flame: player.isJetpackFlameVisible, thrust: player.isJetpackThrustActive
      };
    };

    try {
      player.x = 600;
      tick();
      player.input.press("test:jump", "jump");
      player.input.press("test:left", "left");
      const launched = tick();
      player.input.release("test:jump");
      player.input.release("test:left");
      player.input.press("test:right", "right");
      const turned = tick();
      const afterFlash = Array.from({ length: 6 }, tick).at(-1);

      return { launched, turned, afterFlash, turnsHeard };
    } finally {
      destroy();
    }
  });

  expect(result).toEqual({
    launched: { speed: -300, fuel: 1000, animation: "jump", flame: false, thrust: false },
    turned: { speed: 300, fuel: 1000, animation: "jump", flame: true, thrust: false },
    afterFlash: { speed: 300, fuel: 1000, animation: "jump", flame: false, thrust: false },
    turnsHeard: 1
  });
});

test("the thrust loop continues from a boosted jump into flight and stops on release", async ({ page }) => {
  await page.goto("/tests/fixture.html");

  const result = await page.evaluate(async () => {
    const fixtureUrl = "/src/game/platforms/tests/moving-platform.ts";
    const { createMovingPlatformScene } = await import(fixtureUrl) as typeof platformFixture;
    const { player, step, destroy } = await createMovingPlatformScene({
      platformSpeed: 0, platformWidth: 1200, playerY: 250, jetpack: false
    });

    const { sound, input } = player;
    const thrustSound = player.animations.fly.sounds.thrust;
    const events: string[] = [];
    const stop = sound.stop.bind(sound);
    const ensurePlaying = sound.ensurePlaying.bind(sound);

    sound.ensurePlaying = (clip) => {
      if (clip === thrustSound) {
        events.push("start");
      } else {
        ensurePlaying(clip);
      }
    };

    sound.stop = (clip) => {
      if (clip === thrustSound) {
        events.push("stop");
      } else {
        stop(clip);
      }
    };

    const delta = 1 / 60;
    let now = 0;
    const tick = () => {
      now += delta * 1000;
      step(delta, now);
      return {
        events: [...events],
        flying: player.stats.usingJetpack,
        animation: player.animation.nowPlaying?.name
      };
    };

    try {
      player.x = 600;
      tick();
      input.press("test:shift", "sprint");
      input.press("test:jump", "jump");
      const jumped = tick();

      input.release("test:jump");
      input.release("test:shift");
      input.press("test:jetpack", "jetpack");
      const flying = tick();

      input.release("test:jetpack");
      const coasting = tick();

      return { jumped, flying, coasting };
    } finally {
      destroy();
    }
  });

  expect(result).toEqual({
    jumped: { events: ["start"], flying: false, animation: "flyForward" },
    flying: { events: ["start"], flying: true, animation: "fly" },
    coasting: { events: ["start", "stop"], flying: false, animation: "fly" }
  });
});

test("Shift pressed one frame after a running jump still triggers the boost", async ({ page }) => {
  await page.goto("/tests/fixture.html");

  const result = await page.evaluate(async () => {
    const fixtureUrl = "/src/game/platforms/tests/moving-platform.ts";
    const { createMovingPlatformScene } = await import(fixtureUrl) as typeof platformFixture;
    const { player, step, destroy } = await createMovingPlatformScene({
      platformSpeed: 0, platformWidth: 1200, playerY: 250, jetpack: false
    });

    const delta = 1 / 60;
    let now = 0;
    const tick = () => {
      now += delta * 1000;
      step(delta, now);
      return { vx: player.stats.vx, fuel: player.stats.fuel, animation: player.animation.nowPlaying?.name };
    };

    try {
      player.input.press("test:right", "right");
      tick();
      tick();
      player.input.press("test:jump", "jump");
      const jumped = tick();
      player.input.press("test:shift", "sprint");
      const boosted = tick();
      const coasting = Array.from({ length: 10 }, tick).at(-1);
      return { jumped, boosted, coasting };
    } finally {
      destroy();
    }
  });

  expect(result).toEqual({
    jumped: { vx: 300, fuel: 1000, animation: "jump" },
    boosted: { vx: 600, fuel: 998.6, animation: "flyForward" },
    coasting: { vx: 600, fuel: 998.6, animation: "jump" }
  });
});

test("jumping out of a sprint carries its speed and reaches a higher apex", async ({ page }) => {
  await page.goto("/tests/fixture.html");

  const result = await page.evaluate(async () => {
    const fixtureUrl = "/src/game/platforms/tests/moving-platform.ts";
    const { createMovingPlatformScene } = await import(fixtureUrl) as typeof platformFixture;
    const { player, step, destroy } = await createMovingPlatformScene({
      platformSpeed: 0, platformWidth: 1200, playerY: 250, jetpack: false
    });

    const delta = 1 / 60;
    let now = 0;
    const tick = () => {
      now += delta * 1000;
      step(delta, now);
    };

    const key = (type: "keydown" | "keyup", code: string) => {
      window.dispatchEvent(new KeyboardEvent(type, { code }));
    };

    const prepareGround = () => {
      player.x = 150;
      player.y = 250;
      player.stats.onGround = true;
      player.stats.vy = player.stats.gravity;
    };

    const jump = () => {
      prepareGround();
      const { y, stats: { fuel } } = player;
      key("keydown", "Space");
      tick();
      key("keyup", "Space");
      key("keyup", "ShiftLeft");
      const speed = player.stats.vx;
      let apex = player.y;
      let frames = 1;
      while (player.stats.vy > 0 && frames < 60) {
        tick();
        apex = Math.max(apex, player.y);
        frames++;
      }

      return {
        speed, speedAtApex: player.stats.vx, height: apex - y, frames,
        usedThrust: player.stats.usingJetpack || player.stats.fuel < fuel
      };
    };

    try {
      key("keydown", "ArrowRight");
      prepareGround();
      tick();
      const regular = jump();
      for (let frame = 0; frame < 60 && !player.stats.onGround; frame++) {
        tick();
      }

      tick();
      const regularLanding = { animation: player.animation.nowPlaying?.name, speed: player.stats.vx };
      for (let frame = 0; frame < 24; frame++) {
        tick();
      }

      prepareGround();
      tick();
      key("keydown", "ShiftLeft");
      for (let frame = 0; frame < 14; frame++) {
        prepareGround();
        tick();
      }
      const sprint = jump();
      let tumbled = false;
      for (let frame = 0; frame < 60 && !player.stats.onGround; frame++) {
        tick();
        tumbled ||= player.animation.nowPlaying === player.animations.fall;
      }

      tick();
      const { name: landing } = player.animation.nowPlaying ?? {};
      const brakingSpeed = player.stats.vx;
      for (let frame = 0; frame < 32; frame++) {
        tick();
      }

      return { regular, regularLanding, sprint, tumbled, landing, brakingSpeed, speedAfterLanding: player.stats.vx };
    } finally {
      destroy();
    }
  });

  expect(result.regular).toMatchObject({ speed: 300, speedAtApex: 300, usedThrust: false });
  expect(result.regularLanding).toEqual({ animation: "stop", speed: 300 });
  expect(result.sprint).toMatchObject({ speed: 720, speedAtApex: 720, usedThrust: true });
  expect(result.sprint.height).toBeGreaterThan(result.regular.height * 1.4);
  expect(result.sprint.frames).toBeLessThanOrEqual(result.regular.frames);
  expect(result.tumbled).toBe(false);
  expect(result.landing).toBe("fastStop");
  expect(result.brakingSpeed).toBeGreaterThan(700);
  expect(result.brakingSpeed).toBeLessThan(720);
  expect(result.speedAfterLanding).toBe(300);
});

test("running off a platform at sprint speed keeps horizontal momentum without thrust", async ({ page }) => {
  await page.goto("/tests/fixture.html");

  const result = await page.evaluate(async () => {
    const fixtureUrl = "/src/game/platforms/tests/moving-platform.ts";
    const { createMovingPlatformScene } = await import(fixtureUrl) as typeof platformFixture;
    const { player, step, destroy } = await createMovingPlatformScene({ platformSpeed: 0, playerY: 250, jetpack: false });
    const delta = 1 / 60;
    let now = 0;
    const tick = () => {
      now += delta * 1000;
      step(delta, now);
    };

    try {
      tick();
      player.input.press("test:right", "right");
      player.input.press("test:sprint", "sprint");
      for (let frame = 0; frame < 60 && player.stats.onGround; frame++) {
        tick();
      }

      const { x, y, stats: { vx, fuel } } = player;
      player.input.release("test:right");
      player.input.release("test:sprint");
      const descentAnimations: (string | undefined)[] = [];
      for (let frame = 0; frame < 6; frame++) {
        tick();
        if (player.stats.vy < 0) {
          descentAnimations.push(player.animation.nowPlaying?.name);
        }
      }

      const drift = {
        distance: player.x - x,
        speed: player.stats.vx,
        spentFuel: player.stats.fuel < fuel,
        dropped: player.y < y
      };

      player.input.press("test:jetpack", "jetpack");
      tick();
      return {
        speedAtEdge: vx, drift, descentAnimations,
        speedUnderThrust: player.stats.vx, usingJetpack: player.stats.usingJetpack
      };
    } finally {
      destroy();
    }
  });

  expect(result.speedAtEdge).toBe(720);
  expect(result.drift).toMatchObject({ speed: 720, spentFuel: false, dropped: true });
  expect(result.drift.distance).toBeCloseTo(72);
  expect(result.descentAnimations).toEqual(["fall", "fall", "fall", "fall", "fall", "fall"]);
  expect(result.speedUnderThrust).toBe(0);
  expect(result.usingJetpack).toBe(true);
});

test("sprint started at the platform edge carries the player forward before dropping", async ({ page }) => {
  await page.goto("/tests/fixture.html");

  const result = await page.evaluate(async () => {
    const fixtureUrl = "/src/game/platforms/tests/moving-platform.ts";
    const { createMovingPlatformScene } = await import(fixtureUrl) as typeof platformFixture;
    const { player, step, destroy } = await createMovingPlatformScene({ platformSpeed: 0, playerY: 250, jetpack: false });
    const delta = 1 / 60;
    let now = 0;
    const tick = () => {
      now += delta * 1000;
      step(delta, now);
    };

    try {
      player.x = 258;
      tick();
      const { x, y } = player;
      player.input.press("test:right", "right");
      player.input.press("test:sprint", "sprint");
      tick();
      const starting = player.animation.nowPlaying?.name;
      for (let frame = 0; frame < 5; frame++) {
        tick();
      }

      return {
        starting, speed: player.stats.vx, airborne: !player.stats.onGround,
        distance: player.x - x, drop: y - player.y
      };
    } finally {
      destroy();
    }
  });

  expect(result).toMatchObject({ starting: "sprintStart", speed: 720, airborne: true });
  expect(result.distance).toBeGreaterThan(55);
  expect(result.drop).toBeLessThan(20);
});

test("ground sprint warms up, cancels on release, and stops when the tank runs dry", async ({ page }) => {
  await page.goto("/tests/fixture.html");

  const result = await page.evaluate(async () => {
    const fixtureUrl = "/src/game/platforms/tests/moving-platform.ts";
    const { createMovingPlatformScene, sampleTransition } = await import(fixtureUrl) as typeof platformFixture;
    const { player, step, destroy } = await createMovingPlatformScene({ platformSpeed: 0, playerY: 250, jetpack: false });
    const delta = 1 / 60;
    let now = 0;
    const sample = (onGround = true) => {
      player.stats.onGround = onGround;
      now += delta * 1000;
      step(delta, now);
      return { speed: player.stats.vx, fuel: player.stats.fuel, animation: player.animation.nowPlaying?.name };
    };

    const key = (type: "keydown" | "keyup", code: string) => {
      window.dispatchEvent(new KeyboardEvent(type, { code }));
    };

    try {
      player.updateStats(() => ({ fuel: 1 }));
      key("keydown", "ShiftLeft");
      const idle = sample();
      key("keyup", "ShiftLeft");
      key("keydown", "ArrowRight");
      sample();
      key("keydown", "ShiftLeft");
      const preparing = sample();
      key("keyup", "ShiftLeft");
      const cancelled = sample();
      key("keydown", "ShiftLeft");
      const [warmup, sprinting] = sampleTransition(sample);
      const sprintWidth = player.width;
      const airborne = sample(false);
      const runWidth = player.width;
      key("keyup", "ShiftLeft");
      const released = sample();
      key("keydown", "ShiftLeft");
      player.updateStats(() => ({ fuel: 0.1 }));
      const [lowFuelWarmup, lastBoost] = sampleTransition(sample);
      const empty = sample();
      return {
        idle, preparing, cancelled, warmup, sprinting, airborne, released, lowFuelWarmup, lastBoost, empty,
        keepsRunWidth: sprintWidth === runWidth
      };
    } finally {
      destroy();
    }
  });

  const warmupFrame = { speed: 300, fuel: 1, animation: "sprintStart" };
  expect(result).toEqual({
    idle: { speed: 0, fuel: 1, animation: "stay" },
    preparing: warmupFrame,
    cancelled: { speed: 300, fuel: 1, animation: "run" },
    warmup: warmupFrame,
    sprinting: { speed: 720, fuel: 0.8, animation: "sprint" },
    airborne: { speed: 720, fuel: 0.8, animation: "fall" },
    released: { speed: 300, fuel: 0.8, animation: "run" },
    lowFuelWarmup: { speed: 300, fuel: 0.1, animation: "sprintStart" },
    lastBoost: { speed: 720, fuel: 0, animation: "sprint" },
    empty: { speed: 300, fuel: 0, animation: "run" },
    keepsRunWidth: true
  });
});

test("ground movement brakes with the right animation and keeps the sprint pose across short Shift releases", async ({ page }) => {
  await page.goto("/tests/fixture.html");

  const result = await page.evaluate(async () => {
    const fixtureUrl = "/src/game/platforms/tests/moving-platform.ts";
    const { createMovingPlatformScene } = await import(fixtureUrl) as typeof platformFixture;
    const { player, step, destroy } = await createMovingPlatformScene({
      platformSpeed: 0, platformWidth: 1200, playerY: 250, jetpack: false
    });

    const brakingSound = player.animations.fastStop.sounds["default"];
    const playSound = player.sound.play.bind(player.sound);
    let brakingSoundsPlayed = 0;
    player.sound.play = (sound) => {
      if (sound === brakingSound) {
        brakingSoundsPlayed++;
      }

      return playSound(sound);
    };

    const delta = 1 / 60;
    let now = 0;
    const tick = () => {
      now += delta * 1000;
      step(delta, now);
      return { animation: player.animation.nowPlaying?.name, speed: player.stats.vx, facingLeft: !!player.effects.flipX };
    };

    try {
      tick();
      player.input.press("test:right", "right");
      tick();
      player.input.release("test:right");
      const stop = tick();
      const settled = Array.from({ length: 28 }, tick).at(-1);
      player.input.press("test:right", "right");
      tick();
      player.input.press("test:sprint", "sprint");
      const sprint = Array.from({ length: 15 }, tick).at(-1);
      player.input.release("test:sprint");
      const shortRelease = Array.from({ length: 4 }, tick).at(-1);
      player.input.press("test:sprint", "sprint");
      const resumed = tick();
      player.input.release("test:right");
      player.input.release("test:sprint");
      player.input.press("test:left", "left");
      const fastStop = tick();
      const reverse = Array.from({ length: 24 }, tick).at(-1);

      return { stop, settled, sprint, shortRelease, resumed, fastStop, reverse, brakingSoundsPlayed };
    } finally {
      destroy();
    }
  });

  expect(result.stop).toMatchObject({ animation: "stop", facingLeft: false });
  expect(result.stop.speed).toBeGreaterThan(0);
  expect(result.stop.speed).toBeLessThan(300);
  expect(result.settled).toMatchObject({ animation: "stay", speed: 0 });
  expect(result.sprint).toMatchObject({ animation: "sprint", speed: 720 });
  expect(result.shortRelease).toMatchObject({ animation: "sprint", speed: 300 });
  expect(result.resumed).toMatchObject({ animation: "sprint", speed: 720 });
  expect(result.fastStop).toMatchObject({ animation: "fastStop", facingLeft: false });
  expect(result.fastStop.speed).toBeGreaterThan(300);
  expect(result.fastStop.speed).toBeLessThan(720);
  expect(result.brakingSoundsPlayed).toBe(1);
  expect(result.reverse).toMatchObject({ animation: "run", speed: -300, facingLeft: true });
});

test("sprinting from a standstill starts moving during the shared warmup", async ({ page }) => {
  await page.goto("/tests/fixture.html");

  const result = await page.evaluate(async () => {
    const fixtureUrl = "/src/game/platforms/tests/moving-platform.ts";
    const { createMovingPlatformScene, sampleTransition } = await import(fixtureUrl) as typeof platformFixture;
    const { player, step, destroy } = await createMovingPlatformScene({ platformSpeed: 0, playerY: 250, jetpack: false });
    const delta = 1 / 60;
    let now = 0;

    const sample = () => {
      player.stats.onGround = true;
      now += delta * 1000;
      step(delta, now);
      return { animation: player.animation.nowPlaying?.name, speed: player.stats.vx, fuel: player.stats.fuel };
    };

    try {
      player.input.press("test:sprint", "sprint");
      player.input.press("test:right", "right");
      const [warmup, launched] = sampleTransition(sample);
      return { warmup, launched };
    } finally {
      destroy();
    }
  });

  expect(result).toEqual({
    warmup: { animation: "sprintStart", speed: 300, fuel: 1000 },
    launched: { animation: "sprint", speed: 720, fuel: 999.8 }
  });
});

test("the player brakes into sneak from a run and stops immediately when leaving sneak", async ({ page }) => {
  await page.goto("/tests/fixture.html");

  const result = await page.evaluate(async () => {
    const fixtureUrl = "/src/game/platforms/tests/moving-platform.ts";
    const { createMovingPlatformScene } = await import(fixtureUrl) as typeof platformFixture;
    const { player, step, destroy } = await createMovingPlatformScene({
      platformSpeed: 0, platformWidth: 1200, playerY: 250, jetpack: false
    });

    let frame = 0;
    const tick = () => {
      step(1 / 60, ++frame * 1000 / 60);
      return { animation: player.animation.nowPlaying?.name, speed: player.stats.vx };
    };

    try {
      tick();
      player.input.press("test:right", "right");
      const run = tick();
      player.input.press("test:sneak", "sneak");

      const slowdown = [];
      let movement = tick();
      while (movement.animation === "stop" && slowdown.length < 60) {
        slowdown.push(movement.speed);
        movement = tick();
      }

      const sneak = movement;
      player.input.release("test:sneak");
      player.input.release("test:right");
      const stop = tick();

      player.input.press("test:sneak", "sneak");
      player.input.press("test:right", "right");
      tick();
      player.input.release("test:sneak");
      const resumeRun = tick();
      player.input.release("test:right");
      const delayedStop = tick();

      return { run, slowdown, sneak, stop, resumeRun, delayedStop };
    } finally {
      destroy();
    }
  });

  expect(result).toMatchObject({
    run: { animation: "run", speed: 300 },
    sneak: { animation: "sneak", speed: 135 },
    stop: { animation: "stay", speed: 0 },
    resumeRun: { animation: "run", speed: 300 },
    delayedStop: { animation: "stay", speed: 0 }
  });
  expect(result.slowdown.length).toBeGreaterThan(1);
  expect(result.slowdown[0]).toBeLessThan(300);
  expect(result.slowdown.every((speed, index) => speed >= 135 &&
    (index === 0 || speed <= result.slowdown[index - 1]!))).toBe(true);
});

test("the player sneaks and plays different animations for soft and hard landings", async ({ page }) => {
  await page.goto("/tests/fixture.html");

  const result = await page.evaluate(async () => {
    const fixtureUrl = "/src/game/platforms/tests/moving-platform.ts";
    const { createMovingPlatformScene } = await import(fixtureUrl) as typeof platformFixture;
    const { player, step, destroy } = await createMovingPlatformScene({ platformSpeed: 0, playerY: 250, jetpack: false });
    const delta = 1 / 60;
    let now = 0;

    const sample = () => {
      now += delta * 1000;
      step(delta, now);
      return player.animation.nowPlaying?.name;
    };

    try {
      player.stats.onGround = true;
      window.dispatchEvent(new KeyboardEvent("keydown", { code: "ArrowDown" }));
      window.dispatchEvent(new KeyboardEvent("keydown", { code: "ArrowRight" }));
      const sneaking = sample();
      const speed = player.stats.vx;
      window.dispatchEvent(new KeyboardEvent("keyup", { code: "ArrowDown" }));
      window.dispatchEvent(new KeyboardEvent("keyup", { code: "ArrowRight" }));
      player.y = 520;
      player.updateStats(() => ({ onGround: false, vy: -1000 }));
      const phases = Array.from({ length: 90 }, () => sample());
      const tookFallDamage = player.stats.hp < player.stats.hpMax;
      player.y = 330;
      player.updateStats(() => ({ onGround: false, vy: 0 }));
      const softPhases = Array.from({ length: 48 }, () => sample());

      const { render } = player;
      const drawBitmap = render.drawBitmap.bind(render);
      const centers: number[] = [];
      render.drawBitmap = (payload) => {
        centers.push(payload.x + payload.getScrollOffsetX() + payload.animation.maxWidth * player.effects.scale / 2);
        drawBitmap(payload);
      };

      sample();
      window.dispatchEvent(new KeyboardEvent("keydown", { code: "Space" }));
      const jumping = sample();
      window.dispatchEvent(new KeyboardEvent("keyup", { code: "Space" }));
      const jumpPhases = Array.from({ length: 78 }, () => sample());
      render.drawBitmap = drawBitmap;
      const stationaryJumpAligned = centers.length > 0 && Math.max(...centers) - Math.min(...centers) <= 1;
      player.y = 580;
      player.updateStats(() => ({ onGround: false, vy: 0 }));
      sample();
      player.y = 270;
      player.updateStats(() => ({ vy: -200 }));
      const slowedPhases = Array.from({ length: 30 }, () => sample());
      return {
        sneaking, speed, fell: phases.includes("fall"), landed: phases.includes("land"), recovered: phases.at(-1),
        tookFallDamage,
        softLanding: softPhases.includes("down"),
        tumbledAfterShortFall: softPhases.includes("fall"),
        hardLandingAfterShortFall: softPhases.includes("land"),
        recoveredFromSoftLanding: softPhases.at(-1),
        jumping,
        landedAfterJump: jumpPhases.includes("down"),
        hardLandingAfterJump: jumpPhases.includes("land"),
        stationaryJumpAligned,
        tumbledAfterSlowingDown: slowedPhases.includes("fall"),
        softLandingAfterSlowingDown: slowedPhases.includes("down")
      };
    } finally {
      destroy();
    }
  });

  expect(result).toEqual({
    sneaking: "sneak", speed: 135, fell: true, landed: true, recovered: "stay",
    tookFallDamage: true,
    softLanding: true, tumbledAfterShortFall: false, hardLandingAfterShortFall: false,
    recoveredFromSoftLanding: "stay", jumping: "jump", landedAfterJump: true, hardLandingAfterJump: false,
    stationaryJumpAligned: true, tumbledAfterSlowingDown: false, softLandingAfterSlowingDown: true
  });
});

test("the jetpack prepares on the ground and engages immediately in midair", async ({ page }) => {
  await page.goto("/tests/fixture.html");

  const result = await page.evaluate(async () => {
    const fixtureUrl = "/src/game/platforms/tests/moving-platform.ts";
    const { createMovingPlatformScene, sampleTransition } = await import(fixtureUrl) as typeof platformFixture;
    const { player, step, destroy } = await createMovingPlatformScene({ platformSpeed: 0, playerY: 250, jetpack: false });
    const delta = 1 / 60;
    let now = 0;

    const sample = (onGround: boolean) => {
      player.stats.onGround = onGround;
      now += delta * 1000;
      step(delta, now);
      return { animation: player.animation.nowPlaying?.name, usingJetpack: player.stats.usingJetpack, fuel: player.stats.fuel };
    };

    try {
      player.input.press("test:takeoff", "jetpack");
      const preparing = sample(true);
      player.input.release("test:takeoff");
      const cancelled = sample(true);
      player.input.press("test:takeoff", "jetpack");
      const [warmup, lifted] = sampleTransition(() => sample(true));
      player.input.release("test:takeoff");
      const cutoff = sample(false);
      const descending = Array.from({ length: 46 }, () => sample(false)).at(-1);
      player.input.press("test:takeoff", "jetpack");
      const inAir = sample(false);
      return { preparing, cancelled, warmup, lifted, cutoff, descending, inAir };
    } finally {
      destroy();
    }
  });

  const takeoff = { animation: "takeoff", usingJetpack: false, fuel: 1000 };
  expect(result).toEqual({
    preparing: takeoff,
    cancelled: { animation: "stay", usingJetpack: false, fuel: 1000 },
    warmup: takeoff,
    lifted: { animation: "fly", usingJetpack: true, fuel: 999.9 },
    cutoff: { animation: "fly", usingJetpack: false, fuel: 999.9 },
    descending: { animation: "flyEnd", usingJetpack: false, fuel: 999.9 },
    inAir: { animation: "fly", usingJetpack: true, fuel: 999.8 }
  });
});

test("brief thrust releases keep the flight pose before a sustained release transitions to falling", async ({ page }) => {
  await page.goto("/tests/fixture.html");

  const result = await page.evaluate(async () => {
    const fixtureUrl = "/src/game/platforms/tests/moving-platform.ts";
    const { createMovingPlatformScene } = await import(fixtureUrl) as typeof platformFixture;
    const { player, step, destroy } = await createMovingPlatformScene({ platformSpeed: 0, playerY: 400 });
    const delta = 1 / 60;
    let now = 0;
    const tick = () => {
      now += delta * 1000;
      step(delta, now);
      return player.animation.nowPlaying?.name;
    };

    try {
      const rising = Array.from({ length: 110 }, tick).at(-1);
      player.input.release("test:jetpack");
      const gap = Array.from({ length: 4 }, tick).at(-1);
      const thrustDuringGap = player.stats.usingJetpack;
      player.input.press("test:jetpack", "jetpack");
      const resumed = tick();
      player.input.release("test:jetpack");
      const cutoff = Array.from({ length: 9 }, tick).at(-1);
      const falling = Array.from({ length: 38 }, tick).at(-1);
      const fuelBeforeTurn = player.stats.fuel;
      player.input.press("test:turn", "left");
      const turned = tick();
      const turnFlame = player.isJetpackFlameVisible;
      const turnThrust = player.isJetpackThrustActive;
      const steeredLeft = player.stats.vx < 0;
      Array.from({ length: 6 }, tick);

      return {
        rising, gap, thrustDuringGap, resumed, cutoff, falling,
        turned, turnFlame, turnThrust, steeredLeft,
        flashEnded: !player.isJetpackFlameVisible, fuelUnchanged: player.stats.fuel === fuelBeforeTurn
      };
    } finally {
      destroy();
    }
  });

  expect(result).toEqual({
    rising: "fly", gap: "fly", thrustDuringGap: false, resumed: "fly", cutoff: "flyEnd", falling: "flyFall",
    turned: "flyFall", turnFlame: true, turnThrust: false, steeredLeft: true, flashEnded: true, fuelUnchanged: true
  });
});

test("jetpack thrust brakes a fast descent before lifting the player", async ({ page }) => {
  await page.goto("/tests/fixture.html");

  const result = await page.evaluate(async () => {
    const fixtureUrl = "/src/game/platforms/tests/moving-platform.ts";
    const { createMovingPlatformScene } = await import(fixtureUrl) as typeof platformFixture;
    const { player, step, destroy } = await createMovingPlatformScene({ platformSpeed: 0, playerY: 1000, jetpack: false });
    const delta = 1 / 60;
    let now = 0;
    const tick = () => {
      now += delta * 1000;
      step(delta, now);
      return player.stats.vy;
    };

    try {
      player.stats.vy = -1500;
      player.input.press("test:jetpack", "jetpack");
      const ignition = tick();
      const braking = Array.from({ length: 11 }, tick).at(-1)!;
      player.input.release("test:jetpack");
      const released = tick();
      player.input.press("test:jetpack", "jetpack");
      const ascent = Array.from({ length: 23 }, tick).at(-1)!;
      return { ignition, braking, released, ascent };
    } finally {
      destroy();
    }
  });

  expect(result.ignition).toBeGreaterThan(-1500);
  expect(result.ignition).toBeLessThan(0);
  expect(result.braking).toBeGreaterThan(result.ignition);
  expect(result.braking).toBeLessThan(0);
  expect(result.released).toBeCloseTo(result.braking - 30);
  expect(result.ascent).toBeGreaterThan(0);
});

test("holding Shift boosts jetpack flight and burns fuel faster", async ({ page }) => {
  await page.goto("/tests/fixture.html");

  const result = await page.evaluate(async () => {
    const fixtureUrl = "/src/game/platforms/tests/moving-platform.ts";
    const { createMovingPlatformScene } = await import(fixtureUrl) as typeof platformFixture;
    const { player, step, destroy } = await createMovingPlatformScene({ platformSpeed: 0, playerY: 400 });
    const delta = 1 / 60;
    let now = 0;
    const sample = () => {
      const { fuel } = player.stats;
      now += delta * 1000;
      step(delta, now);
      const { vx, vy } = player.stats;
      return { vx, vy, fuelCost: fuel - player.stats.fuel, boosted: player.jetpackBoosted };
    };

    try {
      player.input.press("test:right", "right");
      const normal = sample();
      window.dispatchEvent(new KeyboardEvent("keydown", { code: "ShiftLeft" }));
      const boosted = sample();
      window.dispatchEvent(new KeyboardEvent("keyup", { code: "ShiftLeft" }));
      const released = sample();

      window.dispatchEvent(new KeyboardEvent("keydown", { code: "ShiftLeft" }));
      player.updateStats(() => ({ fuel: 0.05 }));
      sample();
      const empty = sample();

      return { normal, boosted, released, empty, fuel: player.stats.fuel, animation: player.animation.nowPlaying?.name };
    } finally {
      destroy();
    }
  });

  expect(result.normal).toMatchObject({ vx: 300, boosted: false });
  expect(result.boosted).toMatchObject({ vx: 480, boosted: true });
  expect(result.boosted.vy).toBeGreaterThan(result.normal.vy);
  expect(result.boosted.fuelCost).toBeCloseTo(result.normal.fuelCost * 2);
  expect(result.released).toMatchObject({ vx: 300, boosted: false });
  expect(result.released.fuelCost).toBeCloseTo(result.normal.fuelCost);
  expect(result.empty).toMatchObject({ fuelCost: 0, boosted: false });
  expect(result.fuel).toBe(0);
  expect(result.animation).toBe("flyEnd");
});

test("repeated keyboard events after regaining focus do not reengage sprint", async ({ page }) => {
  await page.goto("/tests/fixture.html");

  const result = await page.evaluate(async () => {
    const moduleUrl = "/src/engine/input.ts";
    const { Input } = await import(moduleUrl) as typeof engineInput;
    const input = new Input(["sprint"], { keyboard: new Map([["ShiftLeft", "sprint"]]), gamepad: new Map() });
    const press = (repeat = false) => {
      window.dispatchEvent(new KeyboardEvent("keydown", { code: "ShiftLeft", repeat }));
      return input.held.has("sprint");
    };

    try {
      const pressed = press();
      window.dispatchEvent(new Event("blur"));
      window.dispatchEvent(new Event("focus"));
      const repeatIgnored = !press(true);
      const freshPress = press();
      return { pressed, repeatIgnored, freshPress };
    } finally {
      input.destroy();
    }
  });

  expect(result).toEqual({ pressed: true, repeatIgnored: true, freshPress: true });
});

test("a gamepad without a standard mapping starts the game and controls the pause menu", async ({ page }) => {
  test.setTimeout(45_000);
  await page.goto("/game.html");

  await page.evaluate(() => {
    const buttons = Array.from({ length: 16 }, () => ({ pressed: false }));
    Object.defineProperty(navigator, "getGamepads", {
      configurable: true,
      value: () => [{ connected: true, mapping: "", buttons, axes: [0, 0] }]
    });
    (window as TestWindow).fakeGamepadButtons = buttons;
  });

  const menu = page.locator("game-menu");
  const startButton = menu.locator("#start");

  await expect(menu).toBeVisible();
  await expect(menu.locator("#gamepad-status")).toContainText("Геймпад подключён без стандартной раскладки");
  await expect(menu.locator("#gamepad-status")).toContainText("Вибрация через браузер недоступна");

  await page.evaluate(() => (window as TestWindow).fakeGamepadButtons![1]!.pressed = true);
  await expect.poll(async () => await menu.isHidden() || await startButton.isDisabled(), {
    message: "The gamepad starts loading the demo"
  }).toBe(true);

  await expect(menu).toBeHidden({ timeout: 30_000 });

  await page.evaluate(() => (window as TestWindow).fakeGamepadButtons![1]!.pressed = false);
  await page.evaluate(() => (window as TestWindow).fakeGamepadButtons![9]!.pressed = true);
  await expect(menu).toBeVisible();

  await page.evaluate(() => (window as TestWindow).fakeGamepadButtons![9]!.pressed = false);
  await page.evaluate(() => new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
  await page.evaluate(() => (window as TestWindow).fakeGamepadButtons![9]!.pressed = true);
  await expect(menu).toBeHidden();
});

test("gamepad button and axis bindings follow settings, including pause", async ({ page }) => {
  await page.goto("/tests/fixture.html");

  const fixtureUrl = "/src/game/tests/fixture.ts";
  const scene = await page.evaluateHandle(async (url) => {
    const { createInteractionScene } = await import(url) as typeof interactionFixture;
    return createInteractionScene();
  }, fixtureUrl);

  const result = await scene.evaluate(async ({ player, destroy }) => {
    const settingsPath = "/src/game/settings.ts";
    const { defaultProjectSettings } = await import(settingsPath) as typeof projectSettings;
    const buttons = Array.from({ length: 16 }, () => ({ pressed: false }));
    const axes = [0, 0, 0];
    const nextFrame = async () => {
      await new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
    };

    Object.defineProperty(navigator, "getGamepads", {
      configurable: true,
      value: () => [{ connected: true, mapping: "", buttons, axes }]
    });

    buttons[4]!.pressed = true;
    buttons[6]!.pressed = true;
    await nextFrame();
    const defaultSprint = player.actions.has("sprint");
    const defaultSneak = player.actions.has("sneak");
    buttons[4]!.pressed = false;
    buttons[6]!.pressed = false;
    await nextFrame();
    const modifiersReleased = !player.actions.has("sprint") && !player.actions.has("sneak");

    const controls = structuredClone(defaultProjectSettings.controls);
    controls.gamepad.jump = [{ button: 5 }];
    controls.gamepad.left = [{ axis: 2, direction: -1 }];
    controls.gamepad.pause = [{ button: 7 }];
    player.game.settings.set("controls", controls);

    buttons[0]!.pressed = true;
    await nextFrame();
    const oldJumpIgnored = !player.actions.has("jump");

    buttons[5]!.pressed = true;
    axes[2] = -0.7;
    await nextFrame();
    const reboundJump = player.actions.has("jump");
    const reboundAxis = player.actions.has("left");

    buttons[7]!.pressed = true;
    await nextFrame();
    const pauseWorks = player.game.status.paused;

    destroy();
    return { defaultSprint, defaultSneak, modifiersReleased, oldJumpIgnored, reboundJump, reboundAxis, pauseWorks };
  });

  expect(result).toEqual({
    defaultSprint: true, defaultSneak: true, modifiersReleased: true,
    oldJumpIgnored: true, reboundJump: true, reboundAxis: true, pauseWorks: true
  });
});

test("jetpack vibration follows intensity and stops at zero", async ({ page }) => {
  await page.goto("/tests/fixture.html");

  const fixtureUrl = "/src/game/platforms/tests/moving-platform.ts";
  const scene = await page.evaluateHandle(async (url) => {
    const { createMovingPlatformScene } = await import(url) as typeof platformFixture;
    return createMovingPlatformScene({ platformSpeed: 0 });
  }, fixtureUrl);

  const effects = await scene.evaluate(({ player, step, destroy }) => {
    const effects: GamepadEffectParameters[] = [];

    Object.defineProperty(navigator, "getGamepads", {
      configurable: true,
      value: () => [{
        connected: true,
        mapping: "standard",
        axes: [0, 0],
        buttons: [],
        vibrationActuator: {
          playEffect: (_type: string, params: GamepadEffectParameters) => {
            effects.push(params);
            return Promise.resolve("complete");
          }
        }
      }]
    });

    step(1 / 60, 1000 / 60);
    step(1 / 60, 2000 / 60);
    player.input.release("test:jetpack");
    step(1 / 60, 3000 / 60);
    player.game.settings.set("vibrationIntensity", 0.5);
    player.input.press("test:jetpack", "jetpack");
    step(1 / 60, 4000 / 60);

    player.input.release("test:jetpack");
    step(1 / 60, 5000 / 60);
    player.game.settings.set("vibrationIntensity", 0);
    player.input.press("test:jetpack", "jetpack");
    step(1 / 60, 6000 / 60);

    destroy();
    return effects;
  });

  expect(effects).toEqual([
    { duration: 200, strongMagnitude: 0.15, weakMagnitude: 0.6 },
    { duration: 200, strongMagnitude: 0.075, weakMagnitude: 0.3 }
  ]);
});
