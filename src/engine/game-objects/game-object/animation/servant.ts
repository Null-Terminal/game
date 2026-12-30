import { EventEmitter, handler } from "#lib/event-emitter";

import { ifAlive } from "#engine/game-objects/decorators";
import { ServantObject } from "#engine/game-objects/servant-object";
import { AnimationInstance } from "#engine/game-objects/game-object/animation/instance";

import type { Animation } from "#engine/animation";
import type { GameObject } from "#engine/game-objects/game-object";

import type * as t from "#engine/game-objects/game-object/animation/types";

export class GameObjectAnimation<T extends GameObject = GameObject> extends ServantObject<T> {
  readonly emitter: EventEmitter<t.AnimationEvents<T["animations"]>>;
  readonly events: Readonly<t.AnimationEvents<T["animations"]>>;

  get nowPlaying() {
    return this.#nowPlaying?.animation ?? null;
  }

  get looping(): Animation | null {
    return this.#nowPlaying?.options.once ? null : this.nowPlaying;
  }

  get source() {
    return this.#nowPlaying?.source ?? null;
  }

  get finished(): boolean {
    return this.#nowPlaying?.finished ?? false;
  }

  #nowPlaying: AnimationInstance | null = null;

  constructor(go: T) {
    super(go);

    const { animationEntries } = go.constructor as typeof GameObject;
    const events = Object.fromEntries(animationEntries.map(([name]) => [name, handler<string>()]));

    this.emitter = new EventEmitter(events as t.AnimationEvents<T["animations"]>);
    this.events = this.emitter.events;

    this.onDestroy(() => this.reset());
  }

  @ifAlive
  play(animation: Animation) {
    this.#play(new AnimationInstance(this.go, animation));
  }

  @ifAlive
  ensurePlaying(animation: Animation) {
    if (this.nowPlaying !== animation) {
      this.play(animation);
    }
  }

  @ifAlive
  playOnce(animation: Animation): Promise<boolean> {
    // После завершения сохраняем последний кадр до смены анимации.
    // При прерывании возвращаем false.
    return new Promise((resolve) => {
      const instance = new AnimationInstance(this.go, animation, { once: true });
      this.#play(instance);

      if (instance.finished || instance.destroyed) {
        resolve(instance.finished);
        return;
      }

      instance.events?.finish.once(() => resolve(true));
      instance.onDestroy(() => resolve(false));
    });
  }

  @ifAlive
  ensurePlayingOnce(animation: Animation) {
    if (this.nowPlaying !== animation || !this.#nowPlaying?.options.once) {
      this.#play(new AnimationInstance(this.go, animation, { once: true }));
    }
  }

  reset() {
    try {
      this.#stop();

    } finally {
      this.emitter.off();
    }
  }

  stop() {
    if (this.#nowPlaying == null) {
      return;
    }

    try {
      this.#stop();

    } finally {
      this.go.onAnimationChange();
    }
  }

  #play(instance: AnimationInstance) {
    if (this.destroyed) {
      throw new Error("Cannot play an animation on a destroyed controller");
    }

    this.#stop();

    // Деструктор мог запустить другую анимацию или уничтожить владельца
    if (this.#nowPlaying != null || this.destroyed || this.go.destroyed) {
      instance.destroy();
      return;
    }

    this.#nowPlaying = instance;

    try {
      this.go.onAnimationChange();
      instance.init();

      if (!instance.destroyed) {
        this.#render(instance);
      }

    } catch (err) {
      if (this.#nowPlaying === instance) {
        this.stop();
      }

      throw err;
    }
  }

  #render(instance: AnimationInstance) {
    const { go } = this;
    let elapsed = 0;

    instance.onDestroy(go.render.setDrawHook((frame) => {
      if (instance.finished) {
        frame.elapsed = elapsed;

      } else if (instance.options.once) {
        elapsed = frame.elapsed;
      }

      if (!go.status.hidden) {
        instance.draw(frame);

        if (!instance.destroyed && go.debug.enabled) {
          go.debug.draw(frame);
        }
      }

      instance.advance(frame.elapsed);
    }));
  }

  #stop() {
    const instance = this.#nowPlaying;
    this.#nowPlaying = null;
    instance?.destroy();
  }
}
