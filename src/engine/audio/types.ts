import type { AudioCategory, SoundEffects } from "#lib/animation-definition";

import type { LoadedSoundEffects } from "#engine/audio/effects";

export interface LoadedSound {
  readonly buffer: AudioBuffer;
  readonly loop: boolean;
  readonly volume: number;
  readonly category?: AudioCategory;
  readonly effects?: LoadedSoundEffects;
}

export type LoadSoundOptions = Omit<LoadedSound, "buffer" | "effects"> & { readonly effects?: SoundEffects };
export type LoadedSoundOptions = LoadSoundOptions & { readonly buffer: AudioBuffer };
