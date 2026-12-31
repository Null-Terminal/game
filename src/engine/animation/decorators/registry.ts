import type { RawAnimationDecorator } from "#lib/animation-definition";

import { DecoratedAnimation } from "#engine/animation/decorators/decorated-animation";

import type { AnimationDecorator, AnimationDecoratorFactory } from "#engine/animation/decorators/types";

const factories = new Map<string, AnimationDecoratorFactory>();

export function registerAnimationDecorator(name: string, factory: AnimationDecoratorFactory) {
  if (factories.has(name)) {
    throw new Error(`Animation decorator "${name}" is already registered`);
  }

  factories.set(name, factory);
}

export function resolveAnimationDecorator(name: string, opts: unknown): AnimationDecorator {
  const factory = factories.get(name);

  if (factory == null) {
    throw new Error(`Unknown animation decorator "${name}"`);
  }

  return factory(opts);
}

export function resolveAnimationDecorators(settings?: readonly RawAnimationDecorator[]): AnimationDecorator | undefined {
  if (settings == null) {
    return;
  }

  let result: AnimationDecorator | undefined;

  for (const { name, options } of settings) {
    const decorator = resolveAnimationDecorator(name, options);
    result = DecoratedAnimation.compose(result, decorator);
  }

  return result;
}
