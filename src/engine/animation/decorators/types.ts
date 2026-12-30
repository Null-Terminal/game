import type { DecoratedAnimation } from "#engine/animation/decorators/decorated-animation";
import type { AnimationSource } from "#engine/animation/types";
import type { GameObject } from "#engine/game-objects/game-object";
import type { ObjectRenderPayload } from "#engine/game-objects/game-object/render";

export type DecoratorInput<T extends AnimationSource> = T | DecoratedAnimation<T>;

export type AnimationDraw = (frame: ObjectRenderPayload) => void;

export type AnimationDecorator = (
  go: GameObject,
  draw: AnimationDraw,
  // Очистка при уничтожении конкретного воспроизведения
  onDestroy: (cleanup: Destructor) => void
) => AnimationDraw;

export type AnimationDecoratorFactory = (opts: unknown) => AnimationDecorator;
