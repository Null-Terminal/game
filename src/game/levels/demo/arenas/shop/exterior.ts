import { World } from "#engine/game";
import { CollisionMode } from "#engine/game-objects";

import type { ArenaRef } from "#engine/game";

import { createDoor, worldAnchor } from "#game/levels/demo/arenas/shop/door";
import { PlatformObject } from "#game/platforms/platform-object";

export async function loadShopFacade(right: number) {
  const [{ shopFacade }, { asphaltRoad }] = await Promise.all([
    import("#game/sprites/buildings/shop-facade"),
    import("#game/terrain/road-object/presets")
  ]);

  const { show, bbox } = asphaltRoad.asphalt;
  const [, , , roadTop] = show.getCollisionBounds(bbox);

  return { show: shopFacade, x: right - shopFacade.maxWidth, y: roadTop };
}

export function createShopEntrance(destination: ArenaRef, { show, x, y }: Awaited<ReturnType<typeof loadShopFacade>>) {
  const origin = { x, y };
  const entrance = createDoor(show, origin, { destination, name: "Дверь магазина", label: "Войти в магазин" });
  const roof = World.of([[PlatformObject, {
    name: "Крыша магазина",
    collision: CollisionMode.OneWayTop,
    bbox: show.getCollisionBounds([x, y, x + show.maxWidth, y + show.maxHeight])
  }]]);

  return {
    ...entrance,
    objects: [...entrance.objects, ...roof],
    basementSpawn: worldAnchor(show, "basementExit", origin)
  };
}
