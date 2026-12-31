import { decorate } from "#engine/animation/decorators/decorate";

import type { AnimationDecorator, DecoratorInput } from "#engine/animation/decorators/types";
import type { AnimationSource } from "#engine/animation/types";

type Edge = number | (() => number);

interface Bounds {
  left?: Edge;
  right?: Edge;
  top?: Edge;
  bottom?: Edge;
}

declare module "#lib/animation-definition/types" {
  interface AnimationDecorators {
    clip: Bounds;
  }
}

export function clip<T extends AnimationSource>(animation: DecoratorInput<T>, bounds: Bounds) {
  return decorate(animation, "clip", bounds);
}

export function createClip(opts: unknown): AnimationDecorator {
  if (opts == null || typeof opts !== "object" || Array.isArray(opts)) {
    throw new TypeError("Expected clip bounds");
  }

  const { left, right, top, bottom } = opts as Bounds;

  const edges = [left, right, top, bottom].filter((edge) => edge !== undefined);

  if (!edges.length || edges.some((edge) => !Number.isFinite(edge) && typeof edge !== "function")) {
    throw new TypeError("Expected finite clip bounds or functions");
  }

  return (go, draw) => (frame) => {
    const { ctx } = frame;

    const x = frame.getScrollOffsetX();
    const y = go.canvas.height + frame.getScrollOffsetY();

    const x1 = left == null ? 0 : read(left) - x;
    const x2 = right == null ? go.canvas.width : read(right) - x;

    const y1 = top == null ? 0 : y - read(top);
    const y2 = bottom == null ? go.canvas.height : y - read(bottom);

    if (x2 <= x1 || y2 <= y1) {
      return;
    }

    ctx.save();

    try {
      ctx.beginPath();
      ctx.rect(x1, y1, x2 - x1, y2 - y1);
      ctx.clip();
      ctx.beginPath();
      draw(frame);

    } finally {
      ctx.restore();
    }
  };
}

function read(edge: Edge): number {
  return typeof edge === "function" ? edge() : edge;
}
