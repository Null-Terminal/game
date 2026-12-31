import type { LoadedSound } from "#engine/audio";
import type { DecoratedAnimation } from "#engine/animation/decorators/decorated-animation";
import type { LoadedAnimation } from "#engine/animation/loaded-animation";
import type { GameObject } from "#engine/game-objects/game-object";
import type { ObjectRenderPayload } from "#engine/game-objects/game-object/render";

export interface AnimationSoundBank {
  readonly default?: LoadedSound;
  readonly [name: string]: LoadedSound | undefined;
}

export interface AnimationDriver {
  sounds?: AnimationSoundBank;
  draw(frame: ObjectRenderPayload): void;
  advance?(elapsed: number): void;
  destroy?(): void;
}

// Фабрика вызывается при запуске; finish завершает только однократное воспроизведение
export type AnimationFactory = (go: GameObject, finish: () => void) => AnimationDriver;

export type AnimationSource = LoadedAnimation | AnimationFactory;

export type Animation = AnimationSource | DecoratedAnimation<AnimationSource>;
