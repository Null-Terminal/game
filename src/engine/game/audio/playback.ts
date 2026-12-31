import { Destroyable } from "#lib/destroyable";
import { EventEmitter, handler } from "#lib/event-emitter";

import { getAudioContext } from "#engine/audio/context";

import type { LoadedSoundEffects } from "#engine/audio/effects";
import type { LoadedSound } from "#engine/audio/types";
import type { BoundEnvelope, SoundPlaybackOptions } from "#engine/game/audio/playback/types";
import type { GameObject } from "#engine/game-objects/game-object";

export class SoundPlayback extends Destroyable {
  readonly emitter = new EventEmitter({ end: handler<void>() });
  readonly events = this.emitter.events;

  get hasFrameEffects() {
    return this.#frameGain != null;
  }

  get position() {
    const { loop, buffer } = this.#sound;
    const time = this.#offset + this.#source.context.currentTime - this.#startedAt;
    return loop ? time % buffer.duration : Math.min(time, buffer.duration);
  }

  readonly #sound: LoadedSound;
  readonly #source: AudioBufferSourceNode;

  readonly #gain: GainNode;
  readonly #frameGain: GainNode | null;
  readonly #envelopes: BoundEnvelope[];

  readonly #startedAt: number;
  readonly #offset: number;

  constructor(sound: LoadedSound, output: AudioNode, { volume = sound.volume, offset = 0, actor }: SoundPlaybackOptions) {
    super();

    const context = getAudioContext();
    const { buffer, effects, loop } = sound;

    const gain = context.createGain();
    gain.gain.value = volume;

    const source = context.createBufferSource();
    source.buffer = buffer;
    source.loop = loop;
    source.connect(gain);

    const hasFrameEffects = effects?.some(({ playback }) => playback?.frameVolumeMultiplier != null);
    const frameGain = hasFrameEffects ? context.createGain() : null;

    this.#sound = sound;
    this.#source = source;

    this.#gain = gain;
    this.#frameGain = frameGain;

    if (frameGain != null) {
      gain.connect(frameGain);
      this.updateFrameVolume(actor);
    }

    this.#offset = offset;
    this.#startedAt = context.currentTime;

    const duration = loop ? Infinity : buffer.duration - offset;
    this.#envelopes = connectSoundEnvelopes(frameGain ?? gain, output, effects, this.#startedAt, duration);

    this.onDestroy(() => {
      source.onended = null;
      source.disconnect();
      gain.disconnect();
      frameGain?.disconnect();

      for (const { gain } of this.#envelopes) {
        gain.disconnect();
      }

      try {
        this.events.end.emit();

      } finally {
        this.emitter.off();
      }
    });

    source.onended = () => super.destroy();
    source.start(this.#startedAt, offset);

    if (context.state === "suspended") {
      void context.resume().catch(() => {});
    }
  }

  setVolume(volume: number, fade?: number) {
    const { gain } = this.#gain;

    if (fade == null) {
      gain.value = volume;
      return;
    }

    const now = this.#source.context.currentTime;
    const current = gain.value;
    gain.cancelScheduledValues(now);

    if (fade > 0) {
      gain.setValueAtTime(current, now);
      gain.linearRampToValueAtTime(volume, now + fade);

    } else {
      gain.setValueAtTime(volume, now);
    }
  }

  updateFrameVolume(actor?: GameObject) {
    if (this.#frameGain == null) {
      return;
    }

    let volume = 1;
    const { effects } = this.#sound;

    if (actor != null && !actor.destroyed && effects != null) {
      for (const { playback } of effects) {
        volume *= playback?.frameVolumeMultiplier?.(actor) ?? 1;
      }
    }

    this.#frameGain.gain.value = volume;
  }

  stop(fade = false) {
    if (this.destroyed) {
      return;
    }

    if (fade) {
      const { currentTime } = this.#source.context;
      const stopAt = this.#releaseSoundEnvelopes(currentTime);

      if (stopAt > currentTime) {
        this.#source.stop(stopAt);
        return;
      }
    }

    this.destroy();
  }

  override destroy() {
    if (this.destroyed) {
      return;
    }

    try {
      this.#source.stop();

    } finally {
      super.destroy();
    }
  }

  #releaseSoundEnvelopes(now: number) {
    let stopAt = now;

    for (const { effect, gain } of this.#envelopes) {
      stopAt = Math.max(stopAt, effect.stop?.(gain.gain, now) ?? now);
    }

    return stopAt;
  }
}

function connectSoundEnvelopes(
  input: AudioNode,
  output: AudioNode,
  effects: LoadedSoundEffects | undefined,
  now: number,
  duration: number
): BoundEnvelope[] {
  const envelopes: BoundEnvelope[] = [];

  let node = input;

  for (const { playback } of effects ?? []) {
    const effect = playback?.envelope;

    if (effect != null) {
      const gain = input.context.createGain();
      effect.start?.(gain.gain, now, duration);

      node.connect(gain);
      node = gain;

      envelopes.push({ effect, gain });
    }
  }

  node.connect(output);
  return envelopes;
}
