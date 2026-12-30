import { decorate } from "#engine/animation/decorators/decorate";
import { drawTranslated } from "#engine/animation/decorators/translate/draw";
import { readMotion, readPoint } from "#engine/animation/decorators/translate/validation";

import type { DecoratedAnimation } from "#engine/animation/decorators/decorated-animation";
import type { AnimationDecorator, DecoratorInput } from "#engine/animation/decorators/types";
import type { Motion, Point } from "#engine/animation/decorators/translate/types";
import type { AnimationSource } from "#engine/animation/types";

// Сразу смещает спрайт на заданное расстояние с учётом масштаба
export function translate<T extends AnimationSource>(
  animation: DecoratorInput<T>,
  offset: Point
): DecoratedAnimation<T> {
  return decorate(animation, "translate", offset);
}

// Плавно смещает спрайт на заданное расстояние с учётом масштаба
export function translateTo<T extends AnimationSource>(
  animation: DecoratorInput<T>,
  offset: Motion
): DecoratedAnimation<T> {
  return decorate(animation, "translateTo", offset);
}

// Плавно перемещает центр нижней границы спрайта к заданной точке мира
export function moveTo<T extends AnimationSource>(
  animation: DecoratorInput<T>,
  target: Motion
): DecoratedAnimation<T> {
  return decorate(animation, "moveTo", target);
}

export function createTranslate(opts: unknown): AnimationDecorator {
  const { x = 0, y = 0 } = readPoint(opts, "translate");

  return (_, draw) => (frame) => {
    drawTranslated(draw, frame, x * frame.scale, y * frame.scale);
  };
}

export function createTranslateTo(opts: unknown): AnimationDecorator {
  const motion = readMotion(opts, "translateTo");
  const { x = 0, y = 0 } = motion;

  return (_, draw) => (frame) => {
    drawTranslated(draw, frame, x * frame.scale, y * frame.scale, motion);
  };
}

export function createMoveTo(opts: unknown): AnimationDecorator {
  const motion = readMotion(opts, "moveTo");
  const { x, y } = motion;

  return (_, draw) => (frame) => {
    const dx = x == null ? 0 : x - frame.getScreenX(0) - frame.width / 2;
    const dy = y == null ? 0 : y - frame.getScreenY(0);

    drawTranslated(draw, frame, dx, dy, motion);
  };
}
