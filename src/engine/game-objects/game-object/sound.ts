import { isInRange } from "#utils/validators";

import type { Subscription } from "#lib/event-emitter";

import { ifAlive } from "#engine/game-objects/decorators";
import { ServantObject } from "#engine/game-objects/servant-object";

import type { LoadedSound } from "#engine/audio";
import type { SoundPlayback } from "#engine/game/audio";
import type { GameObject } from "#engine/game-objects/game-object";

export class GameObjectSound extends ServantObject {
  get volume() {
    return this.#volume;
  }

  set volume(volume: number) {
    if (!isInRange(volume, 0, 1)) {
      throw new RangeError(`${this.constructor.name}.volume: expected a value between 0 and 1`);
    }

    this.#volume = volume;

    for (const [sound, playing] of this.#playing) {
      if (playing != null) {
        playing.setVolume(sound.volume * volume);
        playing.updateFrameVolume(this.go);
      }
    }
  }

  readonly #playing = new Map<LoadedSound, SoundPlayback | null>();
  readonly #playbackIds = new Map<LoadedSound, number>();
  readonly #releasing = new Set<SoundPlayback>();

  #playbackId = 0;
  #volume = 1;
  #cleanup: (() => void) | null = null;
  #volumeUpdates: Subscription | null = null;

  constructor(go: GameObject) {
    super(go);
  }

  @ifAlive
  play(sound: LoadedSound): number {
    if (!isInRange(sound.volume, 0, 1)) {
      throw new RangeError(`${this.constructor.name}.play: volume must be between 0 and 1`);
    }

    this.#ensureSubscribed();
    this.stop(sound);

    const id = ++this.#playbackId;

    this.#playbackIds.set(sound, id);
    this.#playing.set(sound, null);
    this.#syncPlayback();

    return id;
  }

  @ifAlive
  ensurePlaying(sound: LoadedSound) {
    if (!this.#playing.has(sound)) {
      this.play(sound);
    }
  }

  stop(sound: LoadedSound, id?: number) {
    if (id !== undefined && this.#playbackIds.get(sound) !== id) {
      return;
    }

    const playing = this.#playing.get(sound);
    this.#forget(sound);

    if (playing != null) {
      this.#releasing.add(playing);
      playing.stop(true);
    }

    this.#stopVolumeUpdatesIfIdle();
  }

  reset() {
    this.#cleanup?.();
    this.#volume = 1;
  }

  #forget(sound: LoadedSound) {
    this.#playing.delete(sound);
    this.#playbackIds.delete(sound);
  }

  #ensureSubscribed() {
    if (this.#cleanup != null) {
      return;
    }

    const { go } = this;

    const sleep = go.status.events.sleepChange.on(this.#syncPlayback);
    const gameStatus = go.game.status.events.change.on(this.#syncPlayback);

    this.#cleanup = () => {
      this.#cleanup = null;

      sleep.dispose();
      gameStatus.dispose();

      for (const playing of this.#playing.values()) {
        playing?.stop();
      }

      this.#playing.clear();
      this.#playbackIds.clear();

      this.#stopReleasing();
      this.#stopVolumeUpdatesIfIdle();
    };
  }

  readonly #syncPlayback = () => {
    const { go } = this;
    const { sleeping } = go.status;

    const paused = sleeping || !go.game.status.active;

    if (paused) {
      this.#stopReleasing();
    }

    for (const [sound, playing] of this.#playing) {
      if (paused) {
        if (playing != null) {
          this.#playing.set(sound, null);
          playing.stop();
        }

        if (!sound.loop) {
          this.#forget(sound);
        }

      } else if (playing == null) {
        this.#startSource(sound);
      }
    }

    this.#stopVolumeUpdatesIfIdle();
  };

  #startSource(sound: LoadedSound) {
    const { go } = this;

    const playing = go.game.audio.effects.createPlayback(sound, {
      volume: sound.volume * this.#volume,
      actor: go
    });

    playing.events.end.once(() => {
      this.#releasing.delete(playing);

      if (this.#playing.get(sound) === playing) {
        this.#forget(sound);
        this.#stopVolumeUpdatesIfIdle();
      }
    });

    this.#playing.set(sound, playing);

    if (playing.hasFrameEffects) {
      this.#volumeUpdates ??= go.canvas.events.afterRender.on(() => {
        for (const active of this.#playing.values()) {
          active?.updateFrameVolume(go);
        }
      });
    }
  }

  #stopReleasing() {
    for (const playing of this.#releasing) {
      playing.stop();
    }
  }

  #stopVolumeUpdatesIfIdle() {
    if (this.#volumeUpdates == null) {
      return;
    }

    for (const playing of this.#playing.values()) {
      if (playing?.hasFrameEffects) {
        return;
      }
    }

    this.#volumeUpdates.dispose();
    this.#volumeUpdates = null;
  }
}
