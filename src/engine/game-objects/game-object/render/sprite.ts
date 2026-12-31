import { DecoratedAnimation } from "#engine/animation/decorators";
import { alignmentOffset } from "#engine/game-objects/game-object/render/alignment";
import { ServantObject } from "#engine/game-objects/servant-object";
import { AnimationInstance } from "#engine/game-objects/game-object/animation";

import type { AnimationFrames, LoadedAnimation } from "#engine/animation";
import type { SpriteFrame } from "#engine/animation/frame";
import type { RenderPayload } from "#engine/game";
import type { GameObject } from "#engine/game-objects/game-object";
import type { AnimationTarget } from "#engine/game-objects/game-object/animation";
import type { BBoxTuple } from "#engine/rtree";

import type * as t from "#engine/game-objects/game-object/render/types";

export class AnimatedSprite extends ServantObject implements AnimationTarget {
  readonly source: LoadedAnimation;
  readonly options: Readonly<Required<t.AnimatedSpriteOptions>>;

  get scale(): number {
    return this.options.effects.scale ?? 1;
  }

  get width(): number {
    return this.source.maxWidth * this.scale;
  }

  get height(): number {
    return this.source.maxHeight * this.scale;
  }

  get finished(): boolean {
    return this.#instance.finished;
  }

  readonly #instance: AnimationInstance;
  readonly #payload: t.ReusableRenderPayload;

  #frames: AnimationFrames<SpriteFrame>;
  #elapsed = 0;

  constructor(
    go: GameObject,
    animation: t.SpriteSource,
    payload: t.ReusableRenderPayload,
    opts: t.AnimatedSpriteOptions = {}
  ) {
    super(go);

    this.source = animation instanceof DecoratedAnimation ? animation.source : animation;

    this.options = {
      anchorX: opts.anchorX ?? "left",
      anchorY: opts.anchorY ?? "bottom",
      effects: opts.effects == null ? go.effects : { ...go.effects, ...opts.effects },
      once: opts.once ?? false
    };

    this.#payload = payload;
    this.#frames = this.source.getSpriteFrames(this.options.effects);

    this.#instance = this.onDestroy(new AnimationInstance(go, animation, {
      once: this.options.once,
      target: this
    }));

    try {
      this.#instance.init();

      if (go.destroyed) {
        this.destroy();
      }

    } catch (err) {
      this.destroy();
      throw err;
    }
  }

  advance(elapsed: number) {
    if (!this.finished && !this.destroyed) {
      this.#elapsed = elapsed;
      this.#instance.advance(elapsed);
    }
  }

  getCollisionBounds(x: number, y: number): BBoxTuple {
    const { width, height, scale } = this;
    const left = x - alignmentOffset(this.options.anchorX, width);
    const bottom = y - alignmentOffset(this.options.anchorY, height);

    return this.source.getCollisionBounds([left, bottom, left + width, bottom + height], scale);
  }

  draw(frame: RenderPayload, x: number, y: number) {
    if (this.destroyed || this.go.status.hidden) {
      return;
    }

    const { width, height, scale } = this;

    const left = x - alignmentOffset(this.options.anchorX, width);
    const bottom = y - alignmentOffset(this.options.anchorY, height);

    // Декоратор может нарисовать другой спрайт до завершения текущего вызова
    let payload = this.#payload;
    while (payload.locked) {
      payload = payload.getNested();
    }

    payload.update(frame, this.#elapsed, left, bottom);
    payload.width = width;
    payload.height = height;
    payload.scale = scale;
    payload.locked = true;

    try {
      this.#instance.draw(payload);

    } finally {
      payload.locked = false;
    }
  }

  drawBitmap({ ctx, frameIndex, x, y, width, height, decorated }: t.BitmapRenderPayload) {
    const { effects, anchorX, anchorY } = this.options;

    if (!this.#frames.matches(effects)) {
      this.#frames = this.source.getSpriteFrames(effects);
    }

    const image = this.#frames.get(frameIndex);
    const left = x + alignmentOffset(anchorX, width - image.width);
    const bottom = y + alignmentOffset(anchorY, height - image.height);
    const top = ctx.canvas.height - bottom - image.height;

    if (decorated || this.go.render.isVisibleInViewport(left, top, left + image.width, top + image.height)) {
      ctx.drawFrame(image, Math.round(left), Math.round(top));
    }
  }
}
