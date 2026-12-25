import { SoundPlayback } from "#engine/game/audio/playback";

import type { LoadedSound } from "#engine/audio";
import type { SoundPlaybackOptions } from "#engine/game/audio/playback/types";

export class GameEffects {
  readonly #output: AudioNode;

  constructor(output: AudioNode) {
    this.#output = output;
  }

  createPlayback(sound: LoadedSound, options: SoundPlaybackOptions): SoundPlayback {
    return new SoundPlayback(sound, this.#output, options);
  }
}
