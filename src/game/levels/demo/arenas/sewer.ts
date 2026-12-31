import { World, enterArena } from "#engine/game";
import { InteractObject } from "#engine/game-objects";
import { when } from "#engine/game-objects/visitors";

import type { ArenaDefinition, ArenaRef } from "#engine/game";

import { PersonObject } from "#game/characters/person-object";
import { createLadder } from "#game/components";
import { sewerConfig } from "#game/levels/demo/arenas/sewer/config";
import { createTunnel } from "#game/levels/demo/arenas/sewer/tunnel";

export async function createSewer(street: ArenaRef): Promise<ArenaDefinition> {
  const [objects, { ladderSection }] = await Promise.all([
    createTunnel(),
    import("#game/sprites/terrain/ladder")
  ]);

  const { hatch, shaft, tunnel, camera, music } = sewerConfig;
  const { left, right, centerX, surfaceY } = hatch;
  const { floorY } = tunnel;

  const ladder = { centerX, bottomY: floorY, topY: surfaceY };
  const reach = shaft.interaction;

  const climb = createLadder(ladder, {
    name: "Канализационная лестница",
    show: ladderSection,
    bbox: [left - reach.left, floorY - reach.bottom, right + reach.right, floorY + reach.top]
  });

  const exit = World.of([[InteractObject, {
    name: "Выход на улицу",
    bbox: [left, surfaceY, right, surfaceY + shaft.exitHeight],
    visitors: [when(
      (owner, actor) => actor.y >= owner.y - 0.01,
      enterArena(street, { arrivalName: "fromSewer" })
    )]
  }]]);

  return {
    objects: [...objects, ...exit, ...climb],
    music,

    keepLoadedOnArrival: [],

    camera: {
      bounds: { bottom: floorY - camera.belowFloor, top: surfaceY },
      margin: { bottom: camera.bottomMargin }
    },

    arrivals: {
      default: {
        spawn: { x: centerX, y: surfaceY - shaft.spawnDepth },
        afterEnter({ actor }) {
          if (actor instanceof PersonObject) {
            actor.grabLadder(ladder);
          }
        }
      }
    }
  };
}
