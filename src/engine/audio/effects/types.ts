import type { GameObject } from "#engine/game-objects/game-object";

export interface SoundEnvelope {
  start?(gain: AudioParam, now: number, duration: number): void;
  stop?(gain: AudioParam, now: number): number;
}

export interface SoundEffect {
  buffer?: SoundBufferEffect;
  playback?: {
    // Множитель громкости, вычисляемый при запуске звука и после каждого кадра
    frameVolumeMultiplier?(go: GameObject): number;
    envelope?: SoundEnvelope;
  };
}

export interface SoundBufferEffect {
  // Ключ включает имя эффекта и все настройки, от которых зависят сэмплы
  readonly cacheKey: string;
  apply(buffer: AudioBuffer): void;
}

export type LoadedSoundEffects = readonly SoundEffect[];

export type SoundEffectFactory = (settings: unknown) => SoundEffect;
