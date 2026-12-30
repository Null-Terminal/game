import type { BBoxTuple } from "#engine/rtree";

import { createArenaPassage } from "#game/components/arena-passage";
import { turnBack } from "#game/sprites/character/door";

import type { ArenaPassage, ArenaPassageOptions } from "#game/components/arena-passage";

export function createDoor(bbox: BBoxTuple, opts: ArenaPassageOptions): ArenaPassage {
  return createArenaPassage(bbox, opts, () => turnBack);
}
