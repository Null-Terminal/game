import { cache } from "#utils/decorators/cache";

import { AnimationSequence } from "#engine/animation";

import { BackgroundFlowAnimation } from "#engine/game-objects/background-flow-object/animation";
import { BackgroundObject } from "#engine/game-objects/background-object";
import { FlowLayout } from "#engine/game-objects/background-flow-object/layout";
import { BackgroundFlowObjectDebug } from "#engine/game-objects/background-flow-object/debug";
import { BackgroundFlowObjectRender } from "#engine/game-objects/background-flow-object/render";

import type { AnimationDriver } from "#engine/animation";
import type * as go from "#engine/game-objects/game-object";
import type { BackgroundFlowRenderState, DefaultBackgroundFlowObjectOptions } from "#engine/game-objects/background-flow-object/types";

export type * from "#engine/game-objects/background-flow-object/types";

export class BackgroundFlowObject extends BackgroundObject<go.GameObjectOptions<DefaultBackgroundFlowObjectOptions>> {
  static override readonly animations = {
    flow: (object: go.GameObject) => {
      if (!(object instanceof BackgroundFlowObject)) {
        throw new TypeError("Flow animation requires a BackgroundFlowObject");
      }

      return object.#createCompositionDriver();
    }
  };

  override readonly animations = BackgroundFlowObject.animations;

  @cache
  override get animation(): BackgroundFlowAnimation<this> {
    return this.registerAnimation(new BackgroundFlowAnimation(this));
  }

  @cache
  override get render(): BackgroundFlowObjectRender {
    return new BackgroundFlowObjectRender(this);
  }

  @cache
  override get debug(): BackgroundFlowObjectDebug {
    return new BackgroundFlowObjectDebug(this);
  }

  #seed = 0;

  override init() {
    this.#seed = this.options.seed ?? Math.floor(Math.random() * 0x100000000);

    if (this.options.show == null) {
      this.animation.play(this.options.sprites);
    }
  }

  override destroy() {
    if (this.destroyed) {
      return;
    }

    this.#seed = 0;

    super.destroy();
  }

  protected override shouldAutoStretchInfiniteBounds(): boolean {
    return false;
  }

  #createCompositionDriver(): AnimationDriver {
    const sprites = this.animation.sprites ?? this.options.sprites;

    if (sprites.length === 0) {
      throw new Error("Background flow must contain at least one sprite");
    }

    const sequences: AnimationSequence[] = [];

    const sizes: number[] = [];
    const direction = this.options.direction ?? "horizontal";

    let maxWidth = 0;
    let maxHeight = 0;

    for (const sprite of sprites) {
      const sequence = new AnimationSequence(sprite);

      const width = sprite.maxWidth * this.effects.scale;
      const height = sprite.maxHeight * this.effects.scale;

      if (!Number.isFinite(width) || width <= 0 || !Number.isFinite(height) || height <= 0) {
        throw new RangeError("Background flow sprite dimensions must be positive finite numbers");
      }

      sequences.push(sequence);

      const size = direction === "horizontal" ? width : height;
      sizes.push(size);

      maxWidth = Math.max(maxWidth, width);
      maxHeight = Math.max(maxHeight, height);
    }

    const layout = new FlowLayout(sizes, {
      order: this.options.order ?? "shuffle",
      gap: this.options.gap ?? -1,
      seed: this.#seed
    });

    const state: BackgroundFlowRenderState = {
      layout,
      sequences,
      direction,
      maxSize: direction === "horizontal" ? maxWidth : maxHeight
    };

    if (this.bbox == null) {
      this.width = maxWidth;
      this.height = maxHeight;
    }

    return {
      draw: (frame) => this.render.drawComposition(frame, state),

      advance: (elapsed) => {
        for (const sequence of state.sequences) {
          sequence.advance(elapsed);
        }
      },

      destroy: () => {
        state.sequences.length = 0;
      }
    };
  }
}
