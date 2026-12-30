import type { AnimationDecorators } from "#lib/animation-definition";

import { DecoratedAnimation } from "#engine/animation/decorators/decorated-animation";
import { resolveAnimationDecorator } from "#engine/animation/decorators/registry";

import type { AnimationDecorator, DecoratorInput } from "#engine/animation/decorators/types";
import type { AnimationSource } from "#engine/animation/types";

export function decorate<T extends AnimationSource>(
  animation: DecoratorInput<T>,
  decorator: AnimationDecorator
): DecoratedAnimation<T>;

export function decorate<T extends AnimationSource, K extends keyof AnimationDecorators>(
  animation: DecoratorInput<T>,
  name: K,
  opts: AnimationDecorators[K]
): DecoratedAnimation<T>;

export function decorate<T extends AnimationSource>(
  animation: DecoratorInput<T>,
  value: AnimationDecorator | string,
  opts?: unknown
): DecoratedAnimation<T> {
  const decorator = typeof value === "string" ? resolveAnimationDecorator(value, opts) : value;
  return new DecoratedAnimation(animation, decorator);
}
