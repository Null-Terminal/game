import { World, preloadArenaOnContact } from "#engine/game";
import { InteractObject } from "#engine/game-objects";

import type { ArenaRef, WorldObjects } from "#engine/game";
import type { BBoxTuple } from "#engine/rtree";

import { PersonObject } from "#game/characters/person-object";

import type { ComponentOptions } from "#game/components/types";

export function createArenaBoundary(bbox: BBoxTuple, destination: ArenaRef, opts: ComponentOptions = {}): WorldObjects {
  return World.of([[InteractObject, {
    ...opts,
    bbox,
    sleep: false,
    visitors: [preloadArenaOnContact(destination, (actor) => actor instanceof PersonObject)]
  }]]);
}
