import type { SoundEnvelope } from "#engine/audio/effects";
import type { GameObject } from "#engine/game-objects/game-object";

export interface SoundPlaybackOptions {
  volume?: number;
  offset?: number;
  actor?: GameObject | undefined;
}

export interface BoundEnvelope {
  effect: SoundEnvelope;
  gain: GainNode;
}
