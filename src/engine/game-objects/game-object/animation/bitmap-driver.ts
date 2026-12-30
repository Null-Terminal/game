import { AnimationSequence } from "#engine/animation";

import type { AnimationDriver, LoadedAnimation } from "#engine/animation";
import type { AnimationInstance } from "#engine/game-objects/game-object/animation/instance";
import type { BitmapRenderPayload, ObjectRenderPayload } from "#engine/game-objects/game-object/render";

export class BitmapAnimationDriver implements AnimationDriver {
  readonly instance: AnimationInstance;
  readonly sounds;
  readonly #sequence: AnimationSequence;

  #enteredFrame = true;
  #remaining: number | undefined;

  constructor(instance: AnimationInstance, animation: LoadedAnimation) {
    this.instance = instance;
    this.sounds = animation.sounds;

    this.#sequence = new AnimationSequence(animation);

    if (instance.options.once) {
      this.#remaining = this.#sequence.passLength;
    }
  }

  draw(frame: ObjectRenderPayload) {
    const payload = frame as BitmapRenderPayload;

    payload.x = Math.round(frame.x);
    payload.y = Math.round(frame.y);

    payload.frameIndex = this.#sequence.frameIndex;
    payload.animation = this.#sequence.animation;
    payload.decorated = this.instance.decorator != null;

    this.instance.options.target.drawBitmap(payload);
  }

  advance(elapsed: number) {
    if (this.instance.finished) {
      return;
    }

    this.#emitFrame();

    if (this.instance.destroyed) {
      return;
    }

    if (this.#remaining === 1 && this.#sequence.isFrameElapsed(elapsed)) {
      this.instance.finish();
      return;
    }

    this.#enteredFrame = this.#sequence.advance(elapsed);

    if (this.#enteredFrame && this.#remaining != null) {
      this.#remaining--;
    }
  }

  #emitFrame() {
    const { instance } = this;

    const sequence = this.#sequence;
    const { animation } = sequence;

    if (sequence.shouldEmitEvent) {
      instance.go.animation.events[instance.animation.name]?.emit(sequence.sprite.spriteId);
    }

    if (!this.#enteredFrame || instance.destroyed || animation.hooks.frames == null) {
      return;
    }

    this.#enteredFrame = false;
    const hooks = animation.hooks.frames.get(sequence.sprite.spriteId);

    if (hooks != null) {
      for (const hook of hooks) {
        hook(instance.go);
      }
    }
  }
}
