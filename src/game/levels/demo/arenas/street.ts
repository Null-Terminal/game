import type { ArenaDefinition, ArenaRef } from "#engine/game";

import { createCompositePassage } from "#game/components";
import { sewerConfig } from "#game/levels/demo/arenas/sewer/config";
import { createShopEntrance } from "#game/levels/demo/arenas/shop";
import { streetConfig } from "#game/levels/demo/arenas/street/config";
import { ascent, closedManhole, descent } from "#game/sprites/terrain/manhole-descent";

import type { createStreetLayout } from "#game/levels/demo/arenas/street/layout";

export function createStreet(
  layout: Awaited<ReturnType<typeof createStreetLayout>>,
  shop: ArenaRef,
  sewer: ArenaRef
): ArenaDefinition {
  const { centerX, surfaceY, hintGap } = sewerConfig.hatch;
  const entrance = createShopEntrance(shop, layout.shopFacade);

  const manhole = createCompositePassage({ x: centerX, y: surfaceY }, {
    destination: sewer,
    key: "manhole",
    name: "Канализационный люк",
    label: "Открыть люк и спуститься",
    hintGap,
    show: closedManhole,
    enter: descent,
    exit: ascent
  });

  return {
    objects: [...layout.objects, ...entrance.objects, ...manhole.objects],
    music: streetConfig.music,

    arrivals: {
      default: entrance.arrival,
      fromBasement: { spawn: entrance.basementSpawn },
      fromSewer: manhole.arrival
    }
  };
}
