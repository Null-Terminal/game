import { isInRange } from "#utils/validators";

import type { Subscription } from "#lib/event-emitter";

import { getAudioContext, type LoadedSound } from "#engine/audio";
import { ifAlive } from "#engine/game-objects/decorators";
import { ServantObject } from "#engine/game-objects/servant-object";

import type { SoundEnvelope } from "#engine/audio/effects";
import type { GameObject } from "#engine/game-objects/game-object";

type PlayingSource = {
  source: AudioBufferSourceNode;
  gain: GainNode;
  dynamicVolume: boolean;
  envelopes: { effect: SoundEnvelope; gain: GainNode }[];
};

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
        playing.gain.gain.value = this.#gainFor(sound);
      }
    }
  }

  readonly #playing = new Map<LoadedSound, PlayingSource | null>();
  readonly #releasing = new Set<PlayingSource>();

  #volume = 1;
  #cleanup: (() => void) | null = null;
  #volumeUpdates: Subscription | null = null;

  constructor(go: GameObject) {
    super(go);
  }

  @ifAlive
  play(sound: LoadedSound) {
    if (!isInRange(sound.volume, 0, 1)) {
      throw new RangeError(`${this.constructor.name}.play: volume must be between 0 and 1`);
    }

    this.#ensureSubscribed();
    this.stop(sound);

    this.#playing.set(sound, null);
    this.#syncPlayback();
  }

  @ifAlive
  ensurePlaying(sound: LoadedSound) {
    if (!this.#playing.has(sound)) {
      this.play(sound);
    }
  }

  stop(sound: LoadedSound) {
    const playing = this.#playing.get(sound);
    this.#playing.delete(sound);

    if (playing != null) {
      this.#stopSource(playing, true);
    }

    this.#stopVolumeUpdatesIfIdle();
  }

  reset() {
    this.#cleanup?.();
    this.#volume = 1;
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
        if (playing != null) {
          this.#stopSource(playing);
        }
      }

      this.#playing.clear();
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
          this.#stopSource(playing);
        }

        if (!sound.loop) {
          this.#playing.delete(sound);
        }

      } else if (playing == null) {
        this.#startSource(sound);
      }
    }

    this.#stopVolumeUpdatesIfIdle();
  };

  #startSource(sound: LoadedSound) {
    const context = getAudioContext();
    const source = context.createBufferSource();
    const gain = context.createGain();

    source.loop = sound.loop;
    source.buffer = sound.buffer;
    source.connect(gain);
    gain.gain.value = this.#gainFor(sound);

    const now = context.currentTime;
    const duration = sound.loop ? Infinity : sound.buffer.duration;

    let output = gain;
    let dynamicVolume = false;
    const envelopes: PlayingSource["envelopes"] = [];

    const { effects } = sound;

    if (effects != null) {
      for (const { playback } of effects) {
        dynamicVolume ||= playback?.frameVolumeMultiplier != null;

        if (playback?.envelope != null) {
          const envelope = context.createGain();
          playback.envelope.start?.(envelope.gain, now, duration);

          output.connect(envelope);
          output = envelope;

          envelopes.push({ effect: playback.envelope, gain: envelope });
        }
      }
    }

    output.connect(this.go.game.audio.output(sound.category));
    const playing = { source, gain, dynamicVolume, envelopes };

    source.onended = () => {
      this.#disconnect(playing);

      if (this.#playing.get(sound) === playing) {
        this.#playing.delete(sound);
        this.#stopVolumeUpdatesIfIdle();
      }
    };

    this.#playing.set(sound, playing);
    source.start(now);

    if (dynamicVolume) {
      this.#volumeUpdates ??= this.go.canvas.events.afterRender.on(() => {
        for (const [activeSound, active] of this.#playing) {
          if (active?.dynamicVolume) {
            active.gain.gain.value = this.#gainFor(activeSound);
          }
        }
      });
    }

    if (context.state === "suspended") {
      void context.resume().catch(() => {});
    }
  }

  #stopSource(playing: PlayingSource, fade = false) {
    const { source, envelopes } = playing;

    if (fade) {
      const now = source.context.currentTime;

      let stopAt = now;

      for (const { effect, gain } of envelopes) {
        stopAt = Math.max(stopAt, effect.stop?.(gain.gain, now) ?? now);
      }

      if (stopAt > now) {
        this.#releasing.add(playing);
        source.stop(stopAt);
        return;
      }
    }

    source.stop();
    this.#disconnect(playing);
  }

  #disconnect(playing: PlayingSource) {
    const { source, gain, envelopes } = playing;

    this.#releasing.delete(playing);

    source.onended = null;
    source.disconnect();

    gain.disconnect();

    for (const envelope of envelopes) {
      envelope.gain.disconnect();
    }
  }

  #stopReleasing() {
    for (const playing of this.#releasing) {
      this.#stopSource(playing);
    }
  }

  #gainFor(sound: LoadedSound): number {
    const { effects } = sound;

    let volume = sound.volume * this.#volume;

    if (effects != null) {
      for (const effect of effects) {
        volume *= effect.playback?.frameVolumeMultiplier?.(this.go) ?? 1;
      }
    }

    return volume;
  }

  #stopVolumeUpdatesIfIdle() {
    if (this.#volumeUpdates == null) {
      return;
    }

    for (const playing of this.#playing.values()) {
      if (playing?.dynamicVolume) {
        return;
      }
    }

    this.#volumeUpdates.dispose();
    this.#volumeUpdates = null;
  }
}
