import { Destroyable } from "#lib/destroyable";

import { GameEffects } from "#engine/game/audio/effects";
import { AudioMixer } from "#engine/game/audio/mixer";
import { GameMusic } from "#engine/game/audio/music";

import type { Game } from "#engine/game";

export { SoundPlayback } from "#engine/game/audio/playback";

export type { MusicTrack } from "#engine/game/audio/music/types";

export class GameAudio extends Destroyable {
  readonly effects: GameEffects;
  readonly music: GameMusic;

  constructor(game: Game) {
    super();

    const mixer = this.onDestroy(new AudioMixer(game));

    this.effects = new GameEffects(mixer.effects);
    this.music = this.onDestroy(new GameMusic(game, mixer.music));
  }
}
