import { World } from "#engine/game";

import type { WorldObjects } from "#engine/game";
import type { GameObjectVisitors } from "#engine/game-objects/visitors";
import type { BBoxTuple } from "#engine/rtree";

import { PlatformObject } from "#game/platforms/platform-object";

interface BoxOptions {
  // Имя пола для отладки и инспектора
  floorName?: string;

  // Визиторы пола, например звуки шагов и приземления
  floorVisitors?: GameObjectVisitors;
}

export interface Box {
  objects: WorldObjects;
  floorY: number;
}

const thickness = 1;

// Коллайдеры окружают игровую область снаружи
export function createBox(bounds: BBoxTuple, opts: BoxOptions = {}): Box {
  const [left, floorY, right, top] = bounds;
  const { floorName, floorVisitors } = opts;

  const objects = World.of([
    [PlatformObject, {
      ...(floorName === undefined ? {} : { name: floorName }),
      bbox: [left, floorY - thickness, right, floorY],
      visitors: floorVisitors ?? null
    }],

    [PlatformObject, { bbox: [left - thickness, floorY, left, top] }],
    [PlatformObject, { bbox: [right, floorY, right + thickness, top] }],
    [PlatformObject, { bbox: [left, top, right, top + thickness] }]
  ]);

  return { objects, floorY };
}
