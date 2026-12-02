import { foldDeps } from "#utils/fold-deps";

import type { WorldObjects } from "#engine/game";

import { createScaffolding } from "#game/levels/demo/components/scaffolding";

const deps = {
  game: import("#engine/game"),

  pickup: import("#game/interactables/pickup-object")
};

export async function createUpper(): Promise<WorldObjects> {
  const [{ World, PickupObject }, scaffolding] = await Promise.all([
    foldDeps(deps),

    // Верхние ярусы могут выгружаться отдельно от улицы
    createScaffolding(4, 8)
  ]);

  return [
    ...scaffolding.frames,
    ...scaffolding.platforms,
    ...World.of([[PickupObject, { kind: "fuel", x: 3500, y: 2470 }]])
  ];
}
