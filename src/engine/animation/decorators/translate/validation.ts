import { isPositive } from "#utils/validators";

import type { Motion, Point } from "#engine/animation/decorators/translate/types";

export function readPoint(opts: unknown, name: string): Point {
  if (opts == null || typeof opts !== "object") {
    throw new TypeError(`Expected ${name} options`);
  }

  const { x, y } = opts as Point;

  const hasCoordinates = x !== undefined || y !== undefined;
  const validX = x === undefined || Number.isFinite(x);
  const validY = y === undefined || Number.isFinite(y);

  if (!hasCoordinates || !validX || !validY) {
    throw new TypeError(`Expected finite ${name} coordinates`);
  }

  return opts as Point;
}

export function readMotion(opts: unknown, name: string): Motion {
  const motion = readPoint(opts, name) as Motion;
  const { duration, speed } = motion;

  const hasDuration = duration !== undefined;
  const hasSpeed = speed !== undefined;

  if (hasDuration === hasSpeed || !isPositive(duration ?? speed)) {
    throw new RangeError(`Expected a positive duration or speed for ${name}`);
  }

  return { ...motion };
}
