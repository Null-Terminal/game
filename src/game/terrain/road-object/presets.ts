import { roadDebris } from "#game/background/wind-debris-object";
import { asphalt } from "#game/sprites/terrain/asphalt";
import { sidewalk } from "#game/sprites/terrain/sidewalk";

import type { RoadOptions } from "#game/terrain/road-object";

export const asphaltRoad = {
  asphalt: { show: asphalt, bbox: [-Infinity, 0, Infinity, 245] },
  sidewalk: { show: sidewalk, bbox: [-Infinity, 210, Infinity, 275] },
  fog: {
    show: "fog",
    bbox: [-Infinity, -180, Infinity, 266],
    texture: { density: 24, seed: 0x4e2d9a71 },
    opacity: 0.45,
    speed: 12,
    scrollFactor: [0.38, 1],
    sway: 3,
    flow: true
  },
  debris: roadDebris
} satisfies RoadOptions;
