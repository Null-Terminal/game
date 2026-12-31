import { cache } from "#utils/decorators/cache";
import { isInRange } from "#utils/validators";

import { GameObject } from "#engine/game-objects";

import type { AnimationDriver } from "#engine/animation";

import { FogObjectDebug } from "#game/background/fog-object/debug";
import { denseFog, hazeFog } from "#game/background/fog-object/presets";
import { FogObjectRender } from "#game/background/fog-object/render";

import type { FogAppearanceOptions, FogObjectOptions } from "#game/background/fog-object/types";
import type { ProjectGame } from "#game/settings";

export type * from "#game/background/fog-object/types";
export { denseFog, hazeFog } from "#game/background/fog-object/presets";

export class FogObject extends GameObject<FogObjectOptions> {
  declare game: ProjectGame;

  static override readonly animations = {
    fog: (go: GameObject) => FogObject.#createDriver(go),
    haze: (go: GameObject) => FogObject.#createDriver(go, hazeFog),
    dense: (go: GameObject) => FogObject.#createDriver(go, denseFog)
  };

  override readonly animations = FogObject.animations;

  @cache
  override get debug(): FogObjectDebug {
    return new FogObjectDebug(this);
  }

  @cache
  override get render(): FogObjectRender {
    return new FogObjectRender(this);
  }

  override get redrawEvent() {
    return this.options.overlay ? this.canvas.events.overlay : this.canvas.events.background;
  }

  override get sleepable() {
    return false;
  }

  init() {
    if (!Number.isFinite(this.y) || !Number.isFinite(this.height) || this.height <= 0) {
      throw new RangeError("Fog bbox must have finite vertical bounds and positive height");
    }

    if (this.options.show == null) {
      this.animation.play(this.animations.fog);
    }
  }

  static #createDriver(go: GameObject, appearance?: FogAppearanceOptions): AnimationDriver {
    if (!(go instanceof FogObject)) {
      throw new TypeError("Fog animation requires a FogObject");
    }

    const { texture, opacity, speed, flow, sway } = appearance ?? go.options;

    const validOpacity = opacity != null && isInRange(opacity, 0, 1);
    const validSpeed = speed != null && Number.isFinite(speed);
    const validSway = sway == null || Number.isFinite(sway);

    if (texture == null || !validOpacity || !validSpeed || !validSway) {
      throw new RangeError("Fog requires a texture, opacity between 0 and 1, and finite speed and sway");
    }

    const opts: FogAppearanceOptions = { texture, opacity, speed };

    if (flow != null) {
      opts.flow = flow;
    }

    if (sway != null) {
      opts.sway = sway;
    }

    return go.render.createDriver(opts);
  }
}
