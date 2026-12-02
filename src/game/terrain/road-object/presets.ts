import { foldDeps } from "#utils/fold-deps";

import { roadDebris } from "#game/background/wind-debris-object/presets";

import type { RoadOptions } from "#game/terrain/road-object";

const { asphalt, sidewalk } = await foldDeps({
  asphalt: import("#game/sprites/terrain/asphalt"),
  sidewalk: import("#game/sprites/terrain/sidewalk")
});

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
