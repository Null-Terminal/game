import { loadLoadedSound, type LoadedSound, type LoadSoundOptions } from "#engine/audio";

import { GameObject, type GameObjectOptions } from "#engine/game-objects";

import type { DefaultGameObjectOptions } from "#engine/game-objects";

type LoopingSoundOptions = GameObjectOptions<
  Pick<DefaultGameObjectOptions, "keepArenaLoaded"> & { sound: LoadedSound; volume?: number }
>;

export function loadAmbientLoop(
  url: string,
  options?: Partial<Pick<LoadSoundOptions, "category" | "volume" | "effects">>
) {
  return loadLoadedSound(url, {
    loop: true,
    volume: 1,
    effects: { fadeEdges: { inMs: 15, outMs: 15 } },
    ...options
  });
}

export class LoopingSoundObject extends GameObject<LoopingSoundOptions> {
  override get sleepable() {
    return false;
  }

  init() {
    this.sound.volume = this.options.volume ?? 1;
    this.sound.play(this.options.sound);
  }
}
