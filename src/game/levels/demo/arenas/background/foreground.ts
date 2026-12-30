import { foldDeps } from "#utils/fold-deps";

import type { WorldObjects } from "#engine/game";

import { sewerConfig } from "#game/levels/demo/arenas/sewer/config";

const deps = {
  game: import("#engine/game"),
  scenery: import("#game/background/scenery-flow-object"),

  nearRoadVegetation: import("#game/background/presets/near-road-vegetation"),
  nearRoadWrecks: import("#game/background/presets/near-road-wrecks")
};

export async function createForeground(): Promise<WorldObjects> {
  const { World, SceneryFlowObject, nearRoadWrecks, nearRoadVegetation } = await foldDeps(deps);
  const { left, right, foregroundClearance } = sewerConfig.hatch;

  // Оставляем люк видимым между машинами и растительностью
  const sections = [
    [-Infinity, left - foregroundClearance],
    [right + foregroundClearance, Infinity]
  ] as const;

  const objects: WorldObjects = [];

  for (const [index, [start, end]] of sections.entries()) {
    const common = {
      bbox: [start, 75, end, 330],
      overlay: true,
      order: "shuffle",
      fitSprites: true
    } as const;

    objects.push(...World.of([
      [SceneryFlowObject, {
        ...common,
        sprites: nearRoadWrecks,
        gap: [550, 900],
        seed: 111 + index,
        effects: { scale: 0.52 }
      }],

      [SceneryFlowObject, {
        ...common,
        sprites: nearRoadVegetation,
        gap: [500, 800],
        seed: 217 + index,
        effects: { scale: 0.38 }
      }]
    ]));
  }

  return objects;
}
