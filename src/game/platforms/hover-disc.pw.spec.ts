import { expect, test } from "@playwright/test";

import type * as audio from "#engine/audio";

import { createInteractionScene } from "#game/tests/browser";

import type * as platforms from "#game/platforms/platform-object";
import type * as hoverSprite from "#game/sprites/platforms/hover-disc";

test("the hover platform hum follows movement and fades with distance", async ({ page }) => {
  const scene = await createInteractionScene(page);

  const result = await scene.evaluate(async ({ game, player, canvas, destroy }) => {
    const audioUrl = "/src/engine/audio.ts";
    const platformUrl = "/src/game/platforms/platform-object.ts";
    const spriteUrl = "/src/game/sprites/platforms/hover-disc.ts";
    const [{ getAudioContext }, { PlatformObject }, { hoverDisc }] = await Promise.all([
      import(audioUrl) as Promise<typeof audio>,
      import(platformUrl) as Promise<typeof platforms>,
      import(spriteUrl) as Promise<typeof hoverSprite>
    ]);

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
      const pointer = game.world.createPersistentObject(PlatformObject, { show: hoverDisc, x: 100, y: 100 });
      const platform = game.world.objects.get(...pointer)!;
      const baseline = canvas.events.afterRender.size;
      const ctx = canvas.context;
      const frame = { ctx, delta: 1 / 60, now: 1000 };
      const positionListener = (distance: number) => {
        player.x = platform.x + (platform.width - player.width) / 2 + distance;
        player.y = platform.y + (platform.height - player.height) / 2;
      };

      // Громкость гула и затухание с расстоянием применяются последовательно
      const humVolume = () => Number((gains[0]!.gain.value * gains[1]!.gain.value).toFixed(3));

      canvas.events.afterRender.emit();
      const stationary = gains.length;

      canvas.events.main.once(() => {
        platform.move(10, 0);
        positionListener(100);
      });
      canvas.events.scene.emit(frame);
      canvas.events.main.emit(frame);
      const beforeAfterRender = gains.length;
      canvas.events.afterRender.emit();
      const near = humVolume();

      platform.sound.play({ buffer: hoverDisc.sounds.moving.buffer, loop: true, volume: 0.3 });
      platform.move(10, 0);
      positionListener(350);
      canvas.events.afterRender.emit();
      const middle = humVolume();
      platform.sound.volume = 0.5;
      const scaled = humVolume();

      platform.move(10, 0);
      positionListener(600);
      canvas.events.afterRender.emit();
      const far = humVolume();
      const otherSound = Number(gains[2]!.gain.value.toFixed(3));

      canvas.events.afterRender.emit();
      const subscriptionRemoved = canvas.events.afterRender.size === baseline;

      platform.move(10, 0);
      canvas.events.afterRender.emit();
      const restarted = gains.length;

      platform.animation.play(() => ({ draw() {} }));
      platform.move(10, 0);
      canvas.events.afterRender.emit();
      const detachedOnPlay = canvas.events.afterRender.size === baseline - 1 && gains.length === restarted;

      return {
        stationary, beforeAfterRender, near, middle, scaled, far,
        otherSound, subscriptionRemoved, restarted, detachedOnPlay
      };
    } finally {
      context.createGain = createGain;
      destroy();
    }
  });

  expect(result).toEqual({
    stationary: 0,
    beforeAfterRender: 0,
    near: 0.2,
    middle: 0.1,
    scaled: 0.05,
    far: 0,
    otherSound: 0.15,
    subscriptionRemoved: true,
    restarted: 5,
    detachedOnPlay: true
  });
});
