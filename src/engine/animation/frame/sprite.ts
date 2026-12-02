import type { SpriteRegion } from "#lib/animation-definition";

import { AnimationFrame } from "#engine/animation/frame/frame";

import type { FrameEffects } from "#engine/animation/types";

export class SpriteFrame extends AnimationFrame {
  readonly region: Readonly<SpriteRegion>;

  readonly #atlas: ImageBitmap;
  readonly #effects: Readonly<Required<FrameEffects>>;

  constructor(atlas: ImageBitmap, region: Readonly<SpriteRegion>, effects: Readonly<Required<FrameEffects>>) {
    super(region.width * effects.scale, region.height * effects.scale);
    this.region = region;
    this.#atlas = atlas;
    this.#effects = effects;
  }

  override bake(): OffscreenCanvas {
    const canvas = new OffscreenCanvas(this.width, this.height);
    const ctx = canvas.getContext("2d")!;

    const { x, y, width, height } = this.region;
    const { opacity, scale, flipX, flipY } = this.#effects;

    const scaleX = flipX ? -1 : 1;
    const scaleY = flipY ? -1 : 1;

    ctx.scale(scaleX, scaleY);
    ctx.globalAlpha = opacity;
    ctx.drawImage(this.#atlas, x, y, width, height, 0, 0, width * scale * scaleX, height * scale * scaleY);

    return canvas;
  }
}
