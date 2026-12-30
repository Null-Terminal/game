import type { SoundEffects } from "#lib/animation-definition";

import type { LoadedSoundEffects } from "#engine/audio/effects";

export interface LoadedSound {
  readonly buffer: AudioBuffer;
  readonly loop: boolean;
  readonly volume: number;
  readonly effects?: LoadedSoundEffects;
}

export type LoadSoundOptions = Omit<LoadedSound, "buffer" | "effects"> & { readonly effects?: Partial<SoundEffects> };
export type LoadedSoundOptions = LoadSoundOptions & { readonly buffer: AudioBuffer };
