import { decorate } from "#engine/animation/decorators/decorate";

import type { AnimationDecorator, DecoratorInput } from "#engine/animation/decorators/types";
import type { AnimationSource } from "#engine/animation/types";

interface Rotation {
  // Угол по часовой стрелке в радианах, точка поворота в долях размеров от левого верхнего угла
  angle: number;
  originX?: number;
  originY?: number;
}

declare module "#lib/animation-definition/types" {
  interface AnimationDecorators {
    rotate: Rotation;
  }
}

export function rotate<T extends AnimationSource>(animation: DecoratorInput<T>, opts: Rotation) {
  return decorate(animation, "rotate", opts);
}

export function createRotate(opts: unknown): AnimationDecorator {
  if (opts == null || typeof opts !== "object") {
    throw new TypeError("Expected rotation options");
  }

  const { angle, originX = 0.5, originY = 0.5 } = opts as Rotation;

  if (![angle, originX, originY].every(Number.isFinite)) {
    throw new TypeError("Expected finite rotation angle and origin");
  }

  const cos = Math.cos(angle);
  const sin = Math.sin(angle);

  return (_, draw) => (frame) => {
    const { ctx } = frame;

    const x = frame.x + frame.width * originX;
    const y = frame.toCanvasTop(frame.y) + frame.height * originY;

    ctx.save();

    try {
      ctx.transform(cos, sin, -sin, cos, x - cos * x + sin * y, y - sin * x - cos * y);
      draw(frame);

    } finally {
      ctx.restore();
    }
  };
}
