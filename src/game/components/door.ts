import type { BBoxTuple } from "#engine/rtree";

import { createArenaPassage } from "#game/components/arena-passage";
import { turnBack } from "#game/sprites/character/door";

import type { ArenaPassageOptions } from "#game/components/arena-passage";

export function createDoor(bbox: BBoxTuple, opts: ArenaPassageOptions) {
  return createArenaPassage(bbox, opts, () => turnBack);
}
