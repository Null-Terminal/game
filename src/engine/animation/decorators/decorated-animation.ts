import type { AnimationDecorator } from "#engine/animation/decorators/types";
import type { AnimationSource } from "#engine/animation/types";

export class DecoratedAnimation<T extends AnimationSource> {
  static compose(inner: AnimationDecorator | undefined, outer: AnimationDecorator): AnimationDecorator {
    if (inner == null) {
      return outer;
    }

    return (go, draw, onDestroy) => outer(go, inner(go, draw, onDestroy), onDestroy);
  }

  name: string;

  readonly source: T;
  readonly decorator: AnimationDecorator;

  constructor(animation: T | DecoratedAnimation<T>, decorator: AnimationDecorator) {
    this.name = animation.name;
    this.source = animation instanceof DecoratedAnimation ? animation.source : animation;

    const inner = typeof animation === "function" ? undefined : animation.decorator;
    this.decorator = DecoratedAnimation.compose(inner, decorator);
  }
}
