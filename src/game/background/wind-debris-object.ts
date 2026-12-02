import { cache } from "#utils/decorators/cache";

import { GameObject, type AnimationInstance } from "#engine/game-objects";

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
    wind: (go: GameObject) => WindDebrisObject.#createPlayback(go),
    road: (go: GameObject) => WindDebrisObject.#createPlayback(go, roadDebris),
    storm: (go: GameObject) => WindDebrisObject.#createPlayback(go, stormDebris)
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
      this.play(this.animations.wind);
    }
  }

  static #createPlayback(go: GameObject, preset?: WindDebrisSceneOptions): AnimationInstance {
    if (!(go instanceof WindDebrisObject)) {
      throw new TypeError("Wind animation requires a WindDebrisObject");
    }

    const { seed, wind, motion, particles } = preset ?? go.options;

    const validSeed = seed != null && Number.isFinite(seed);
    const hasScene = validSeed && wind != null && motion != null && particles != null;

    const validParticleCounts = hasScene && Object.values(particles).every((options) => {
      if (options == null) {
        return true;
      }

      const { count } = options;
      return Number.isInteger(count) && count >= 0 && count <= 100;
    });

    if (!validParticleCounts) {
      throw new RangeError("Wind debris requires a scene with a finite seed and particle counts from 0 to 100");
    }

    return go.render.createPlayback({ seed, wind, motion, particles });
  }
}
