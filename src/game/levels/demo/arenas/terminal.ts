import { Arena, World } from "#engine/game";

import type { ArenaDefinition } from "#engine/game";

import { barrel } from "#game/sprites/platforms/barrel";
import { scaffoldPlank } from "#game/sprites/platforms/scaffold-plank";
import { PlatformObject } from "#game/platforms/platform-object";
import { PickupObject } from "#game/interactables/pickup-object";

export function createTerminalArena(): ArenaDefinition {
  return {
    objects: World.of([
      [PlatformObject, { show: barrel, x: 4890, y: 233 }],
      [PlatformObject, { show: barrel, x: 4970, y: 233 }],
      [PlatformObject, { show: scaffoldPlank.intact, x: 4910, y: 390 }],
      [PickupObject, { kind: "fuel", x: 5120, y: 270 }]
    ])
  };
}

export const terminalArena = Arena.ref(createTerminalArena, "terminal");
