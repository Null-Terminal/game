import { expect, test } from "@playwright/test";

import type * as fixture from "#game/platforms/tests/moving-platform";
import type * as elevatorFixture from "#game/platforms/elevator-object/tests/fixture";
import type * as personModule from "#game/characters/person-object";
import type * as barrelModule from "#game/sprites/platforms/barrel";

test("a visited surface controls running footsteps", async ({ page }) => {
  await page.goto("/tests/fixture.html");

  const events = await page.evaluate(async () => {
    const fixtureUrl = "/src/game/platforms/tests/moving-platform.ts";
    const barrelUrl = "/src/game/sprites/platforms/barrel.ts";
    const { createMovingPlatformScene } = await import(fixtureUrl) as typeof fixture;
    const { barrel } = await import(barrelUrl) as typeof barrelModule;
    const { player, platform, plank, step, destroy } = await createMovingPlatformScene({
      platformSpeed: 0,
      playerY: 250,
      jetpack: false
    });

    const wood = plank.sounds["footstep"];
    const metal = barrel.sounds["footstep"];
    const events: string[] = [];

    const soundName = (sound: typeof wood) => {
      if (sound === wood) {
        return "wood";
      }

      if (sound === metal) {
        return "metal";
      }

      return "unknown";
    };

    player.sound.play = (sound) => { events.push(`play:${soundName(sound)}`); return 1; };
    player.sound.stop = (sound) => { events.push(`stop:${soundName(sound)}`); };

    let now = 0;
    const tick = () => {
      now += 1000 / 60;
      step(1 / 60, now);
    };

    player.input.press("test:right", "right");
    tick();
    tick();
    tick();

    platform.animation.play(barrel);
    tick();

    player.input.release("test:right");
    tick();

    destroy();
    return events;
  });

  expect(events).toEqual(["play:wood", "stop:wood", "play:metal", "stop:metal"]);
});

test("footstep audio is rebuilt when a pooled visitor returns", async ({ page }) => {
  await page.goto("/tests/fixture.html");

  const result = await page.evaluate(async () => {
    const fixtureUrl = "/src/game/platforms/tests/moving-platform.ts";
    const personUrl = "/src/game/characters/person-object.ts";
    const { createMovingPlatformScene } = await import(fixtureUrl) as typeof fixture;
    const { PersonObject } = await import(personUrl) as typeof personModule;
    const { player, step, destroy } = await createMovingPlatformScene({
      platformSpeed: 0,
      playerY: 250,
      jetpack: false
    });

    let plays = 0;
    let stops = 0;
    player.sound.play = () => ++plays;
    player.sound.stop = () => { stops++; };

    player.input.press("test:right", "right");
    step(1 / 60, 1000 / 60);
    player.destroy();

    const pointer = player.world.createPersistentObject(PersonObject, { x: 150, y: 250 });
    const reused = player.world.objects.get(...pointer);
    step(1 / 60, 2000 / 60);

    const result = { sameObject: reused === player, plays, stops };
    destroy();
    return result;
  });

  expect(result).toEqual({ sameObject: true, plays: 2, stops: 1 });
});

test("landing reports impact speed, while resting contact reports zero", async ({ page }) => {
  await page.goto("/tests/fixture.html");

  const speeds = await page.evaluate(async () => {
    const fixtureUrl = "/src/game/platforms/tests/moving-platform.ts";
    const { createMovingPlatformScene } = await import(fixtureUrl) as typeof fixture;
    const { platform, step, destroy } = await createMovingPlatformScene({
      platformSpeed: 0,
      playerY: 300,
      jetpack: false
    });

    const speeds: number[] = [];
    const visit = platform.visit.bind(platform);
    platform.visit = (go, status, speed) => {
      speeds.push(speed ?? 0);
      visit(go, status, speed);
    };

    for (let frame = 1; frame <= 30; frame++) {
      step(1 / 60, frame * 1000 / 60);
    }

    destroy();
    return speeds;
  });

  expect(speeds.some((speed) => speed > 0)).toBe(true);
  expect(speeds.at(-1)).toBe(0);
});

test("landing plays once while the visitor remains on the surface", async ({ page }) => {
  await page.goto("/tests/fixture.html");

  const plays = await page.evaluate(async () => {
    const fixtureUrl = "/src/game/platforms/tests/moving-platform.ts";
    const { createMovingPlatformScene } = await import(fixtureUrl) as typeof fixture;
    const { player, plank, step, destroy } = await createMovingPlatformScene({
      platformSpeed: 0,
      playerY: 300,
      jetpack: false
    });

    const { landing } = plank.sounds;

    let plays = 0;
    player.sound.play = (sound) => { plays += Number(sound === landing); return 1; };

    for (let frame = 1; frame <= 30; frame++) {
      step(1 / 60, frame * 1000 / 60);
    }

    destroy();
    return plays;
  });

  expect(plays).toBe(1);
});

test("landing speed accounts for the movement of the surface", async ({ page }) => {
  await page.goto("/tests/fixture.html");

  const landing = await page.evaluate(async () => {
    const fixtureUrl = "/src/game/platforms/tests/moving-platform.ts";
    const { createMovingPlatformScene } = await import(fixtureUrl) as typeof fixture;
    const { player, platform, step, destroy } = await createMovingPlatformScene({
      platformSpeed: -180,
      playerY: 300,
      jetpack: false
    });

    const landings: { impactSpeed: number; expectedSpeed: number }[] = [];
    const visit = platform.visit.bind(platform);

    platform.visit = (go, status, speed) => {
      if (speed != null && speed > 0 && landings.length === 0) {
        const surfaceSpeed = (platform.y - platform.prevY) * 60;
        landings.push({ impactSpeed: speed, expectedSpeed: surfaceSpeed - player.stats.vy });
      }

      visit(go, status, speed);
    };

    for (let frame = 1; frame <= 30; frame++) {
      step(1 / 60, frame * 1000 / 60);
    }

    destroy();
    return landings[0] ?? null;
  });

  expect(landing).not.toBeNull();
  expect(landing!.impactSpeed).toBeCloseTo(landing!.expectedSpeed, 4);
});

for (const rider of ["floor", "roof"] as const) {
  test(`the elevator ${rider} uses metal footsteps`, async ({ page }) => {
    await page.goto("/tests/fixture.html");

    const playedMetal = await page.evaluate(async (rider) => {
      const fixtureUrl = "/src/game/platforms/elevator-object/tests/fixture.ts";
      const { createElevatorScene } = await import(fixtureUrl) as typeof elevatorFixture;
      const { player, elevator } = await createElevatorScene({ rider });
      player.canvas.stop();

      const roofTop = elevator.render.ceilingBounds?.[3];
      const top = rider === "roof" ? roofTop : elevator.y + elevator.height;

      if (top == null) {
        throw new Error("Elevator surface is missing");
      }

      player.x = elevator.x + 60;
      player.y = top + 0.001;
      player.stats.vy = 0;

      let playedMetal = false;
      const surface = rider === "roof" ? elevator.options.cabin.ceiling! : elevator.options.show;
      player.sound.play = (sound) => { playedMetal ||= sound === surface.sounds["footstep"]; return 1; };
      player.input.press("test:right", "right");

      const ctx = player.canvas.context;

      for (let frame = 1; frame <= 3; frame++) {
        const payload = { ctx, delta: 1 / 60, now: frame * 1000 / 60 };
        player.canvas.events.beforeRender.emit(payload);
        player.canvas.events.background.emit(payload);
        player.canvas.events.scene.emit(payload);
        player.canvas.events.interact.emit(payload);
        player.canvas.events.main.emit(payload);
        player.canvas.events.overlay.emit(payload);
        player.canvas.events.ui.emit(payload);
        player.canvas.events.afterRender.emit();
      }

      player.game.destroy();
      return playedMetal;
    }, rider);

    expect(playedMetal).toBe(true);
  });
}
