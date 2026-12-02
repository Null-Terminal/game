import { GameObject } from "#engine/game-objects/game-object";

import type { LoadedSound } from "#engine/audio";
import type { DefaultGameObjectOptions, GameObjectOptions } from "#engine/game-objects/game-object";

export type LoopingSoundOptions = GameObjectOptions<
  Pick<DefaultGameObjectOptions, "keepArenaLoaded"> & { sound: LoadedSound; volume?: number }
>;

export class LoopingSoundObject extends GameObject<LoopingSoundOptions> {
  override get sleepable() {
    return false;
  }

  init() {
    this.sound.volume = this.options.volume ?? 1;
    this.sound.play(this.options.sound);
  }
}
