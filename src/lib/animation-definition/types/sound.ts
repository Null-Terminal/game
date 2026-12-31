import type { SoundEffects } from "#lib/animation-definition/types/registries";

export interface AnimationSound extends RawAnimationSound {
  effects?: Partial<SoundEffects>;
}

export interface RawAnimationSound {
  url: string;
  loop?: boolean;
  volume?: number;
  effects?: Readonly<Record<string, unknown>>;
}
