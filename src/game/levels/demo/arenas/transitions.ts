import { World, preloadArenaOnContact } from "#engine/game";
import { InteractObject } from "#engine/game-objects";

import type { ArenaRef } from "#engine/game";
import type { BBoxTuple } from "#engine/rtree";

import { PersonObject } from "#game/characters/person-object";

export function createTransitions({ street, upper }: { street: ArenaRef; upper: ArenaRef }) {
  return World.of([
    [InteractObject, boundary([2600, 1050, 4700, 3200], upper)],
    [InteractObject, boundary([2600, 1750, 4700, 2050], street)],
    [InteractObject, boundary([3500, 2050, 4300, 3000], street)]
  ]);
}

function boundary(bbox: BBoxTuple, destination: ArenaRef) {
  return {
    bbox,
    sleep: false,
    visitors: [preloadArenaOnContact(destination, (actor) => actor instanceof PersonObject)]
  };
}
