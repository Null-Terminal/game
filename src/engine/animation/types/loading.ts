import type { Animation as AnimationData, RawAnimation } from "#lib/animation-definition";

import type { LoadedSound } from "#engine/audio";
import type { LoadedAnimation } from "#engine/animation/loaded-animation";

export type Import<T> = T | Promise<{ default: T }>;

export interface LoadSpriteOptions {
  removeBackground?: boolean | string;
  tolerance?: number;
}

export interface SpriteLoadData {
  headers: { contentType: string };
  data: ArrayBuffer;
  options: LoadSpriteOptions;
}

interface AnimationNames<S extends string, C extends string> {
  params?: {
    sounds?: Record<S, unknown>;
    clips?: Record<C, unknown>;
  } | undefined;
}

export interface LoadAnimationOptions<S extends string = string, C extends string = string> {
  sprite?: LoadSpriteOptions;
  animation: (AnimationData & AnimationNames<S, C>) | Promise<{ default: RawAnimation & AnimationNames<S, C> }>;
}

export type AnimationSounds<S extends string> = Readonly<Record<S, LoadedSound>>;
export type AnimationClips<S extends string, C extends string> = Readonly<Record<C, LoadedAnimation<AnimationSounds<S>>>>;
