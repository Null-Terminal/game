import { SeededRandom } from "#utils/seeded-random";
import { foldDeps } from "#utils/fold-deps";

import { GameObjectRender } from "#engine/game-objects";

import type { AnimationDriver } from "#engine/animation";
import type { ObjectRenderPayload } from "#engine/game-objects";

import { sampleWindRange } from "#game/background/wind-debris-object/utils";

import type { WindDebrisObject } from "#game/background/wind-debris-object";
import type { WindParticle } from "#game/background/wind-debris-object/particles/particle";
import type { WindDebrisSceneOptions } from "#game/background/wind-debris-object/types";

const { NewspaperParticle, TumbleweedParticle } = await foldDeps({
  newspaper: import("#game/background/wind-debris-object/particles/newspaper"),
  tumbleweed: import("#game/background/wind-debris-object/particles/tumbleweed")
});

export class WindDebrisRender extends GameObjectRender<WindDebrisObject> {
  readonly #particles: WindParticle[] = [];

  #scene: WindDebrisSceneOptions | null = null;
  #random: SeededRandom | null = null;
  #lastElapsed = 0;

  #nextGustAt = 0;
  #gustStartedAt = -Infinity;
  #gustDuration = 0;
  #gustStrength = 0;

  createDriver(scene: WindDebrisSceneOptions): AnimationDriver {
    const random = new SeededRandom(scene.seed);
    const cameraX = this.go.game.camera.x;
    const viewWidth = this.go.canvas.width;
    const { wind, motion, particles } = scene;

    this.#scene = scene;
    this.#random = random;
    this.#particles.length = 0;
    this.#lastElapsed = 0;
    this.#nextGustAt = sampleWindRange(random, wind.initialDelay);
    this.#gustStartedAt = -Infinity;
    this.#gustDuration = 0;
    this.#gustStrength = 0;

    if (particles.tumbleweed != null) {
      for (let i = 0; i < particles.tumbleweed.count; i++) {
        this.#particles.push(new TumbleweedParticle({
          random,
          cameraX,
          viewWidth,
          wind,
          motion,
          options: particles.tumbleweed
        }));
      }
    }

    if (particles.newspaper != null) {
      for (let i = 0; i < particles.newspaper.count; i++) {
        this.#particles.push(new NewspaperParticle({
          random,
          cameraX,
          viewWidth,
          wind,
          motion,
          options: particles.newspaper
        }));
      }
    }

    return {
      draw: this.#drawParticles,
      destroy: this.#clear
    };
  }

  readonly #clear = () => {
    this.#particles.length = 0;
    this.#scene = null;
    this.#random = null;
  };

  readonly #drawParticles = (frame: ObjectRenderPayload) => {
    const { ctx, elapsed } = frame;

    if (!this.go.game.settings.get("dynamicEffects")) {
      this.#lastElapsed = elapsed;
      return;
    }

    const { width, height } = this.go.canvas;
    const scene = this.#scene;
    const random = this.#random;

    if (scene == null || random == null) {
      return;
    }

    const { wind } = scene;
    const cameraX = frame.getScrollOffsetX();
    const cameraY = frame.getScrollOffsetY();
    const delta = Math.min(wind.maxDelta, Math.max(0, (elapsed - this.#lastElapsed) / 1000));

    this.#lastElapsed = elapsed;

    if (elapsed >= this.#nextGustAt) {
      this.#gustStartedAt = elapsed;
      this.#gustDuration = sampleWindRange(random, wind.duration);
      this.#gustStrength = sampleWindRange(random, wind.strength);
      this.#nextGustAt = elapsed + this.#gustDuration + sampleWindRange(random, wind.pause);
    }

    let gust = 0;

    if (elapsed < this.#gustStartedAt + this.#gustDuration) {
      const progress = (elapsed - this.#gustStartedAt) / this.#gustDuration;
      gust = Math.sin(Math.PI * progress) * this.#gustStrength;
    }

    ctx.save();
    // Сохраняем чёткие пиксели при масштабировании и повороте спрайтов
    ctx.imageSmoothingEnabled = false;
    const collectDebugParts = this.go.options.debug != null && this.go.debug.enabled;

    for (const particle of this.#particles) {
      particle.advance(elapsed, delta, gust, cameraX, width);
      const part = particle.draw(ctx, elapsed, gust, cameraX, cameraY, width, height, collectDebugParts);

      if (part != null) {
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.globalAlpha = 1;
        this.go.debug.drawPart(frame, part);
      }
    }

    ctx.restore();
  };
}
