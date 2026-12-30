import { expect, test } from "@playwright/test";

import type * as definitionModule from "#lib/animation-definition";

import type * as audioModule from "#engine/audio";
import type * as animationModule from "#engine/animation";
import type * as collisionModule from "#engine/game-objects/collision-status";
import type * as colliderModule from "#engine/game-objects/collider-object";

import { createInteractionScene } from "#game/tests/browser";

import type * as acidModule from "#game/sprites/hazards/acid";
import type * as liquidModule from "#game/terrain/liquid-object";
import type * as roadModule from "#game/terrain/road-object";
import type * as waterModule from "#game/sprites/hazards/water";

test("water leaves health unchanged while acid damages per elapsed frame", async ({ page }) => {
  const scene = await createInteractionScene(page);

  const result = await scene.evaluate(({ player, canvas, createLiquid, destroy }) => {
    const water = createLiquid("water");
    const acid = createLiquid("acid");

    const initialHp = player.stats.hp;
    water.visit(player);
    const afterWater = player.stats.hp;

    acid.visit(player);
    const afterAcid = player.stats.hp;

    const result = {
      initialHp,
      afterWater,
      afterAcid,
      expectedDamage: 35 * canvas.delta
    };

    destroy();

    return result;
  });

  expect(result.afterWater).toBe(result.initialHp);
  expect(result.initialHp - result.afterAcid).toBeCloseTo(result.expectedDamage);
  expect(result.expectedDamage).toBeGreaterThan(0);
});

test("acid contact sound plays while the player stands still and stops on exit", async ({ page }) => {
  const scene = await createInteractionScene(page);

  const result = await scene.evaluate(async ({ canvas, createLiquid, player, destroy }) => {
    const acidUrl = "/src/game/sprites/hazards/acid.ts";
    const { acid } = await import(acidUrl) as typeof acidModule;
    const events: string[] = [];
    const positions: number[] = [];

    player.sound.play = (sound) => {
      if (sound === acid.sounds.contact) {
        events.push("play");
      }
      return 1;
    };

    player.sound.stop = (sound) => {
      if (sound === acid.sounds.contact) {
        events.push("stop");
      }
    };

    try {
      createLiquid("acid");
      const ctx = canvas.context;
      let now = 1000;

      for (const x of [430, 430, 100, 100, 430]) {
        player.x = x;
        player.y = 10;
        player.stats.vy = 0;
        const frame = { ctx, delta: 1 / 60, now: now += 1000 / 60 };
        canvas.events.main.emit(frame);
        canvas.events.afterRender.emit();
        positions.push(player.x);
      }

      return { events, positions };
    } finally {
      destroy();
    }
  });

  expect(result).toEqual({ events: ["play", "stop", "play"], positions: [430, 430, 100, 100, 430] });
});

test("liquids replace dry footsteps and share one wet loop", async ({ page }) => {
  const scene = await createInteractionScene(page);

  const events = await scene.evaluate(async ({ game, player, canvas, destroy }) => {
    const liquidUrl = "/src/game/terrain/liquid-object.ts";
    const roadUrl = "/src/game/terrain/road-object.ts";
    const waterUrl = "/src/game/sprites/hazards/water.ts";
    const acidUrl = "/src/game/sprites/hazards/acid.ts";
    const collisionUrl = "/src/engine/game-objects/collision-status.ts";
    const [{ LiquidObject }, { RoadObject, asphaltRoad }, { water }, { acid }, { CollisionStatus }] = await Promise.all([
      import(liquidUrl) as Promise<typeof liquidModule>,
      import(roadUrl) as Promise<typeof roadModule>,
      import(waterUrl) as Promise<typeof waterModule>,
      import(acidUrl) as Promise<typeof acidModule>,
      import(collisionUrl) as Promise<typeof collisionModule>
    ]);

    try {
      const waterOptions: liquidModule.LiquidObjectOptions = { kind: "water", bbox: [400, 210, 550, 275] };
      const acidOptions: liquidModule.LiquidObjectOptions = { kind: "acid", bbox: [620, 210, 770, 275] };

      const road = game.world.createPersistentObject(RoadObject, { ...asphaltRoad, name: "Test road" });
      const support = game.world.objects.get(...road)?.refs["support"];
      if (support == null) {
        throw new Error("Road support was not created");
      }

      game.world.createPersistentObject(LiquidObject, waterOptions);
      game.world.createPersistentObject(LiquidObject, acidOptions);

      const sounds = new Map([
        [asphaltRoad.asphalt.show.sounds.footstep, "dry"],
        [water.sounds.footstep, "wet"],
        [acid.sounds.footstep, "wet"]
      ]);

      const events: string[] = [];

      player.sound.play = (sound) => {
        const name = sounds.get(sound);
        if (name != null) {
          events.push(`play:${name}`);
        }
        return 1;
      };
      player.sound.stop = (sound) => {
        const name = sounds.get(sound);
        if (name != null) {
          events.push(`stop:${name}`);
        }
      };

      const ctx = canvas.context;
      let now = 1000;

      const stepAt = (x: number, visitSupportLast = false) => {
        player.x = x;
        player.y = 245;
        player.stats.vy = 0;
        const frame = { ctx, delta: 1 / 60, now: now += 1000 / 60 };

        canvas.events.beforeRender.emit(frame);
        canvas.events.background.emit(frame);
        canvas.events.scene.emit(frame);
        canvas.events.interact.emit(frame);
        canvas.events.main.emit(frame);
        if (visitSupportLast) {
          support.visit(player, CollisionStatus.BottomCollision);
        }

        canvas.events.ui.emit(frame);
        canvas.events.afterRender.emit();
      };

      player.input.press("test:right", "right");
      stepAt(100);
      stepAt(420, true);
      stepAt(650);
      player.input.release("test:right");
      stepAt(650);
      player.input.press("test:right", "right");
      stepAt(900);

      return events;
    } finally {
      destroy();
    }
  });

  expect(events).toEqual(["play:dry", "stop:dry", "play:wet", "stop:wet", "play:dry", "stop:dry"]);
});

test("overlapping surfaces choose separate sounds when landing on a silent collider", async ({ page }) => {
  const scene = await createInteractionScene(page);
  const played = await scene.evaluate(async ({ game, player, canvas, destroy }) => {
    const animationUrl = "/src/engine/animation.ts";
    const colliderUrl = "/src/engine/game-objects/collider-object.ts";
    const definitionUrl = "/src/lib/animation-definition.ts";
    const liquidUrl = "/src/game/terrain/liquid-object.ts";
    const waterUrl = "/src/game/sprites/hazards/water.ts";
    const [{ LoadedAnimation }, { ColliderObject }, { AnimationDefinition }, { LiquidObject }, { water }] =
      await Promise.all([
        import(animationUrl) as Promise<typeof animationModule>,
        import(colliderUrl) as Promise<typeof colliderModule>,
        import(definitionUrl) as Promise<typeof definitionModule>,
        import(liquidUrl) as Promise<typeof liquidModule>,
        import(waterUrl) as Promise<typeof waterModule>
      ]);

    try {
      const landing = { ...water.sounds.footstep, loop: false };
      const step = { ...water.sounds.footstep, volume: 0.2 };
      const lowerArea = new LoadedAnimation(water.image, AnimationDefinition.fromRaw({
        params: {
          ...water.animation.params,
          visitors: { footsteps: { priority: 10, landing: { sound: "landing" }, step: { sound: "step" } } }
        },
        sprites: [...water.animation]
      }), { landing, step: water.sounds.footstep });

      const upperArea = new LoadedAnimation(water.image, AnimationDefinition.fromRaw({
        params: {
          ...water.animation.params,
          visitors: { footsteps: { priority: 20, step: { sound: "step" } } }
        },
        sprites: [...water.animation]
      }), { step });

      const upperOptions: liquidModule.LiquidObjectOptions = {
        kind: "water", bbox: [350, 230, 560, 285], show: upperArea
      };

      const lowerOptions: liquidModule.LiquidObjectOptions = {
        kind: "water", bbox: [340, 210, 550, 285], show: lowerArea
      };

      const { world } = game;
      world.createPersistentObject(ColliderObject, { bbox: [300, 220, 600, 245] });
      world.createPersistentObject(LiquidObject, upperOptions);
      world.createPersistentObject(LiquidObject, lowerOptions);

      const sounds: string[] = [];
      player.sound.play = (sound) => {
        if (sound === landing) {
          sounds.push("landing:10");
        } else if (sound === step) {
          sounds.push("step:20");
        } else if (sound === water.sounds.footstep) {
          sounds.push("step:10");
        }
        return 1;
      };

      player.x = 420;
      player.y = 250;
      player.stats.onGround = false;
      player.stats.vy = -500;
      player.input.press("test:right", "right");

      const ctx = canvas.context;
      const frame = { ctx, delta: 1 / 60, now: 1000 };
      canvas.events.beforeRender.emit(frame);
      canvas.events.scene.emit(frame);
      canvas.events.interact.emit(frame);
      canvas.events.main.emit(frame);
      canvas.events.ui.emit(frame);
      canvas.events.afterRender.emit();

      return sounds;
    } finally {
      destroy();
    }
  });

  expect(played).toEqual(["landing:10", "step:20"]);
});

test("acid bubbles are audible without contact and fade to silence", async ({ page }) => {
  const scene = await createInteractionScene(page);

  const result = await scene.evaluate(async ({ game, player, canvas, createLiquid, destroy }) => {
    const audioUrl = "/src/engine/audio.ts";
    const { getAudioContext } = await import(audioUrl) as typeof audioModule;
    void game.audio;

    const context = getAudioContext();
    const createGain = context.createGain.bind(context);
    const gains: GainNode[] = [];
    context.createGain = () => {
      const gain = createGain();
      gains.push(gain);
      return gain;
    };

    try {
      // Центр лужи в фикстуре находится в точке (450, 20)
      player.x = 350 - player.width / 2;
      player.y = 20 - player.height / 2;
      const acid = createLiquid("acid");
      const overlaps = game.world.findInteractCollisions(
        player.x, player.y, player.x + player.width, player.y + player.height
      ).some(({ object }) => object === acid);

      // Базовая громкость и затухание от расстояния применяются последовательно
      const volume = () => gains.reduce((value, node) => value * node.gain.value, 1);
      const nearby = volume();

      player.x -= 600;
      canvas.events.afterRender.emit();

      return { overlaps, nearby, far: volume() };
    } finally {
      context.createGain = createGain;
      destroy();
    }
  });

  expect(result.overlaps).toBe(false);
  expect(result.nearby).toBeCloseTo(0.65);
  expect(result.far).toBe(0);
});
