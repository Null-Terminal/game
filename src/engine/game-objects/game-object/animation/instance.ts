import { EventEmitter, handler, type EventChannel } from "#lib/event-emitter";

import { DecoratedAnimation, type AnimationDecorator, type AnimationDraw } from "#engine/animation/decorators";
import { attachAnimationHooks } from "#engine/animation/hooks";
import { ServantObject } from "#engine/game-objects/servant-object";
import { BitmapAnimationDriver } from "#engine/game-objects/game-object/animation/bitmap-driver";

import type { Animation, AnimationDriver, AnimationSource } from "#engine/animation";
import type { LoadedSound } from "#engine/audio";

import type { GameObject } from "#engine/game-objects/game-object";
import type { AnimationInstanceOptions } from "#engine/game-objects/game-object/animation/types";
import type { ObjectRenderPayload } from "#engine/game-objects/game-object/render";

export class AnimationInstance extends ServantObject {
  readonly animation: Animation;

  readonly source: AnimationSource;
  readonly decorator: AnimationDecorator | undefined;

  readonly options: Required<AnimationInstanceOptions>;

  get emitter() {
    if (!this.options.once || this.destroyed) {
      return null;
    }

    if (this.#emitter == null) {
      this.#emitter = new EventEmitter({ finish: handler<void>() });
      this.onDestroy(() => this.#emitter?.off());
    }

    return this.#emitter;
  }

  get events() {
    return this.emitter?.events;
  }

  get finished() {
    return this.#finished;
  }

  #emitter?: EventEmitter<{ finish: EventChannel<void> }>;
  #finished = false;

  #driver?: AnimationDriver;
  #draw?: AnimationDraw;

  constructor(go: GameObject, animation: Animation, opts: AnimationInstanceOptions = {}) {
    super(go);

    this.animation = animation;
    this.source = animation instanceof DecoratedAnimation ? animation.source : animation;
    this.decorator = typeof animation === "function" ? undefined : animation.decorator;

    this.options = {
      once: opts.once ?? false,
      target: opts.target ?? go.render
    };
  }

  init() {
    const { go, source: animation } = this;

    let driver: AnimationDriver;

    if (typeof animation !== "function") {
      driver = new BitmapAnimationDriver(this, animation);

    } else {
      driver = animation(go, () => this.finish());
    }

    if (this.destroyed) {
      driver.destroy?.();
      return;
    }

    if (driver.destroy != null) {
      this.onDestroy(() => driver.destroy?.());
    }

    this.#driver = driver;

    if (typeof animation !== "function") {
      const detach = attachAnimationHooks(animation.hooks.play, go);

      if (this.destroyed) {
        detach?.();
        return;
      }

      const hooks = animation.hooks.stop;

      // Деструкторы выполняются в обратном порядке
      for (let i = hooks.length - 1; i >= 0; i--) {
        const hook = hooks[i]!;
        this.onDestroy(() => hook(go));
      }

      this.onDestroy(detach);
    }

    const sound = driver.sounds?.default;

    if (sound != null && !this.finished) {
      this.#playSound(sound);
    }

    if (this.decorator != null) {
      this.#draw = this.decorator(go, driver.draw.bind(driver), (cleanup) => {
        if (this.destroyed) {
          cleanup();

        } else {
          this.onDestroy(cleanup);
        }
      });
    }
  }

  draw(frame: ObjectRenderPayload) {
    if (this.destroyed) {
      return;
    }

    if (this.#draw != null) {
      this.#draw(frame);

    } else {
      this.#driver?.draw(frame);
    }
  }

  advance(elapsed: number) {
    if (!this.destroyed && !this.finished) {
      this.#driver?.advance?.(elapsed);
    }
  }

  finish() {
    if (!this.options.once || this.#finished || this.destroyed) {
      return;
    }

    this.#finished = true;
    this.#emitter?.events.finish.emit();
  }

  #playSound(sound: LoadedSound) {
    const id = this.go.sound.play(sound);
    const stopSound = () => this.go.sound.stop(sound, id);

    if (sound.loop && this.events != null) {
      this.events.finish.once(stopSound);
      this.onDestroy(() => {
        if (!this.finished) {
          stopSound();
        }
      });

    } else {
      this.onDestroy(stopSound);
    }
  }
}
