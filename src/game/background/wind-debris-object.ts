import { cache } from "#utils/decorators/cache";

import { GameObject } from "#engine/game-objects";

import type { AnimationDriver } from "#engine/animation";

import { roadDebris, stormDebris } from "#game/background/wind-debris-object/presets";
import { WindDebrisObjectDebug } from "#game/background/wind-debris-object/debug";
import { WindDebrisRender } from "#game/background/wind-debris-object/render";

import type { WindDebrisOptions, WindDebrisSceneOptions } from "#game/background/wind-debris-object/types";
import type { ProjectGame } from "#game/settings";

export type {
  NewspaperOptions,
  TumbleweedOptions,
  WindDebrisOptions,
  WindDebrisSceneOptions,
  WindOptions,
  WindParticleMotionOptions,
  WindParticleOptions,
  WindRange
} from "#game/background/wind-debris-object/types";

export { roadDebris, stormDebris } from "#game/background/wind-debris-object/presets";

export class WindDebrisObject extends GameObject<WindDebrisOptions> {
  declare game: ProjectGame;

  static override readonly animations = {
    wind: (go: GameObject) => WindDebrisObject.#createDriver(go),
    road: (go: GameObject) => WindDebrisObject.#createDriver(go, roadDebris),
    storm: (go: GameObject) => WindDebrisObject.#createDriver(go, stormDebris)
  };

  override readonly animations = WindDebrisObject.animations;

  @cache
  override get debug(): WindDebrisObjectDebug {
    return new WindDebrisObjectDebug(this);
  }

  @cache
  override get render(): WindDebrisRender {
    return new WindDebrisRender(this);
  }

  override get redrawEvent() {
    return this.canvas.events.background;
  }

  override get sleepable() {
    return false;
  }

  init() {
    if (this.options.show == null) {
      this.animation.play(this.animations.wind);
    }
  }

  static #createDriver(go: GameObject, preset?: WindDebrisSceneOptions): AnimationDriver {
    if (!(go instanceof WindDebrisObject)) {
      throw new TypeError("Wind animation requires a WindDebrisObject");
    }

    const { seed, wind, motion, particles } = preset ?? go.options;

    const validSeed = seed != null && Number.isFinite(seed);
    const hasScene = validSeed && wind != null && motion != null && particles != null;

    const validParticleCounts = hasScene && Object.values(particles).every((opts) => {
      if (opts == null) {
        return true;
      }

      const { count } = opts;
      return Number.isInteger(count) && count >= 0 && count <= 100;
    });

    if (!validParticleCounts) {
      throw new RangeError("Wind debris requires a scene with a finite seed and particle counts from 0 to 100");
    }

    return go.render.createDriver({ seed, wind, motion, particles });
  }
}
