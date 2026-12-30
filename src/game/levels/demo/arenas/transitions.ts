import type { ArenaRef } from "#engine/game";

import { createArenaBoundary } from "#game/components";

export function createTransitions({ street, upper }: { street: ArenaRef; upper: ArenaRef }) {
  return [
    ...createArenaBoundary([2600, 1050, 4700, 3200], upper),
    ...createArenaBoundary([2600, 1750, 4700, 2050], street),
    ...createArenaBoundary([3500, 2050, 4300, 3000], street)
  ];
}
