export { DecoratedAnimation } from "#engine/animation/decorators/decorated-animation";
export { registerAnimationDecorator, resolveAnimationDecorators } from "#engine/animation/decorators/registry";
export { decorate } from "#engine/animation/decorators/decorate";

export { clip } from "#engine/animation/decorators/clip";
export { rotate } from "#engine/animation/decorators/rotate";
export { scatter, type ScatterOptions } from "#engine/animation/decorators/scatter";
export { translate, translateTo, moveTo } from "#engine/animation/decorators/translate";

export type {
  AnimationDecorator,
  AnimationDecoratorFactory,
  AnimationDraw,
  DecoratorInput
} from "#engine/animation/decorators/types";
