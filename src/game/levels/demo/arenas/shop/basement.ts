import type { ArenaDefinition, ArenaRef } from "#engine/game";

import { shopBasementConfig } from "#game/levels/demo/arenas/shop/basement/config";
import { createBackdrop, createBox, createStairAscent } from "#game/components";

export async function createShopBasement(shop: ArenaRef, street: ArenaRef): Promise<ArenaDefinition> {
  const { shopBasement } = await import("#game/sprites/buildings/shop-basement");

  const { backgroundColor, music } = shopBasementConfig;

  const backdrop = createBackdrop(shopBasement, {
    name: "Подвал магазина",
    backgroundColor
  });

  const { origin } = backdrop;

  const box = createBox(shopBasement.anchor("room").boundsFrom(origin), {
    floorName: "Пол подвала",
    floorVisitors: shopBasement.visitors
  });

  const shopExit = createStairAscent(shopBasement.anchor("door").boundsFrom(origin), {
    destination: shop,
    name: "Выход из подвала в магазин",
    label: "Подняться в магазин",
    arrivalName: "fromBasement"
  });

  const streetExit = createStairAscent(shopBasement.anchor("streetDoor").boundsFrom(origin), {
    destination: street,
    name: "Выход из подвала на улицу",
    label: "Выйти на улицу",
    arrivalName: "fromBasement"
  });

  return {
    objects: [...backdrop.objects, ...box.objects, ...shopExit.objects, ...streetExit.objects],
    camera: backdrop.camera,
    music,

    autoUnload: false,
    keepLoadedOnArrival: [],

    arrivals: { default: shopExit.arrival }
  };
}
