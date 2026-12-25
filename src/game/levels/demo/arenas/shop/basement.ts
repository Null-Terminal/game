import type { ArenaDefinition, ArenaRef } from "#engine/game";

import { shopBasementConfig } from "#game/levels/demo/arenas/shop/basement/config";
import { createDoor } from "#game/levels/demo/arenas/shop/door";
import { createRoom } from "#game/levels/demo/arenas/shop/room";

export async function createShopBasement(shop: ArenaRef, street: ArenaRef): Promise<ArenaDefinition> {
  const { shopBasement } = await import("#game/sprites/buildings/shop-basement");

  const { origin, floorY, objects, cameraFocus } = createRoom(shopBasement, "Подвал магазина", "Пол подвала");

  const shopExit = createDoor(shopBasement, origin, {
    destination: shop,
    name: "Выход из подвала в магазин",
    label: "Подняться в магазин",
    floorY,
    arrivalName: "fromBasement"
  });

  const streetExit = createDoor(shopBasement, origin, {
    destination: street,
    name: "Выход из подвала на улицу",
    label: "Выйти на улицу",
    anchor: "streetDoor",
    floorY,
    arrivalName: "fromBasement"
  });

  return {
    objects: [...objects, ...shopExit.objects, ...streetExit.objects],
    music: shopBasementConfig.music,
    autoUnload: false,
    keepLoadedOnArrival: [],
    arrivals: { default: { spawn: shopExit.spawn, cameraFocus } }
  };
}
