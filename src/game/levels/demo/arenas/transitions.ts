import { World } from "#engine/game";

import type { ArenaRef } from "#engine/game";
import type { BBoxTuple } from "#engine/rtree";

import { ArenaBoundaryObject } from "#game/world/arena-boundary-object";

export function createTransitions({ street, upper }: { street: ArenaRef; upper: ArenaRef }) {
  return World.of([
    [ArenaBoundaryObject, boundary([2600, 1050, 4700, 3200], upper)],
    [ArenaBoundaryObject, boundary([2600, 1750, 4700, 2050], street)],
    [ArenaBoundaryObject, boundary([3500, 2050, 4300, 3000], street)]
  ]);
}

function boundary(bbox: BBoxTuple, destination: ArenaRef) {
  return {
    bbox,
    isLoaded: (world: World) => world.arenas.getByRef(destination)?.loaded === true,
    load: (world: World) => world.arenas.loadArena(destination)
  };
}
