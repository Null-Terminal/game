import { Destroyable } from "#lib/destroyable";

import { loadSound } from "#engine/audio";
import { SoundPlayback } from "#engine/game/audio/playback";

import type { Game } from "#engine/game";
import type { MusicTrack, TrackState } from "#engine/game/audio/music/types";

export class GameMusic extends Destroyable {
  readonly game: Game;

  readonly #output: AudioNode;

  #track: TrackState | null = null;

  #playback: SoundPlayback | null = null;
  #releasing: SoundPlayback | null = null;

  constructor(game: Game, output: AudioNode) {
    super();

    this.game = game;
    this.#output = output;

    this.onDestroy(() => {
      this.#track = null;
      this.#stopAll();
    });
    this.onDestroy(game.status.events.change.on(() => this.#sync()));
  }

  // При совпадении URL сохраняет источник и его эффекты, обновляя только громкость
  play(track: MusicTrack) {
    if (this.destroyed) {
      return;
    }

    const current = this.#track;
    const volume = track.volume ?? 1;

    if (current?.url === track.url) {
      if (current.volume === volume) {
        return;
      }

      current.volume = volume;

      this.#playback?.setVolume(volume, track.volumeFade ?? 0);

      return;
    }

    const next = this.#track = { ...track, volume, offset: 0 };

    this.#fadePlayback();

    void this.#load(next);
  }

  stop() {
    this.#track = null;
    this.#fadePlayback();
  }

  #sync() {
    const track = this.#track;

    if (!this.game.status.active) {
      if (track != null && this.#playback != null) {
        track.offset = this.#playback.position;
      }

      this.#stopAll();
      return;
    }

    if (track?.sound == null || this.#playback != null || this.#releasing != null) {
      return;
    }

    this.#playback = new SoundPlayback(track.sound, this.#output, {
      volume: track.volume,
      offset: track.offset
    });
  }

  async #load(track: TrackState) {
    try {
      const sound = await loadSound(track.url, {
        loop: true,
        volume: 1,
        ...(track.effects != null && { effects: track.effects })
      });

      if (this.#track === track) {
        track.sound = sound;
        this.#sync();
      }

    } catch (err) {
      if (this.#track === track) {
        this.#track = null;
        console.warn(`Music "${track.url}" could not be played`, err);
      }
    }
  }

  #fadePlayback() {
    const playback = this.#playback;

    if (playback == null) {
      return;
    }

    this.#playback = null;
    this.#releasing = playback;

    playback.events.end.once(() => {
      if (this.#releasing === playback) {
        this.#releasing = null;
        this.#sync();
      }
    });

    playback.stop(true);
  }

  #stopAll() {
    const playback = this.#playback;
    const releasing = this.#releasing;

    this.#playback = null;
    this.#releasing = null;

    playback?.stop();
    releasing?.stop();
  }
}
