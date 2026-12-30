import type { AnimationDecorators } from "#lib/animation-definition/types/registries";

export type AnimationDecoratorSettings = {
  [K in keyof AnimationDecorators]: {
    name: K;
    options: AnimationDecorators[K]
  }
}[keyof AnimationDecorators];

// Имена из JSON проверяются при загрузке анимации
export interface RawAnimationDecorator {
  name: string;
  options: unknown;
}
