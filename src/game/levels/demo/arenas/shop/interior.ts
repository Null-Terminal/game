import { World } from "#engine/game";
import { BackgroundObject } from "#engine/game-objects";

import type { ArenaDefinition, ArenaRef } from "#engine/game";

import { PickupObject } from "#game/interactables/pickup-object";
import { createBackdrop, createBox, createDoor, createStairDescent } from "#game/components";
import { shopInteriorConfig } from "#game/levels/demo/arenas/shop/interior/config";

import type { PickupOptions } from "#game/interactables/pickup-object";

export async function createShop(street: ArenaRef, basement: ArenaRef): Promise<ArenaDefinition> {
  const [{ shopInterior }, { basementHatch }] = await Promise.all([
    import("#game/sprites/buildings/shop-interior"),
    import("#game/sprites/buildings/basement-hatch")
  ]);

  const { backgroundColor, music, loot } = shopInteriorConfig;

  const backdrop = createBackdrop(shopInterior, {
    name: "Интерьер магазина",
    backgroundColor
  });

  const { origin } = backdrop;

  const box = createBox(shopInterior.anchor("room").boundsFrom(origin), {
    floorName: "Пол магазина",
    floorVisitors: shopInterior.visitors
  });

  const exit = createDoor(shopInterior.anchor("door").boundsFrom(origin), {
    destination: street,
    name: "Выход из магазина",
    label: "Выйти на улицу"
  });

  const hatchAnchor = shopInterior.anchor("basementHatch").positionFrom(origin);
  const hatchPosition = basementHatch.anchor("floor").originFrom(hatchAnchor);

  const hatch = World.of([[BackgroundObject, { show: basementHatch, ...hatchPosition }]]);
  const stairs = createStairDescent(basementHatch.anchor("door").boundsFrom(hatchPosition), {
    destination: basement,
    name: "Лестница в подвал",
    label: "Спуститься в подвал",
    edgeY: basementHatch.anchor("edge").positionFrom(hatchPosition).y
  });

  const pickups = loot.map(({ kind, anchor }): [typeof PickupObject, PickupOptions] => [
    PickupObject,
    { kind, key: anchor, x: shopInterior.anchor(anchor).positionFrom(origin).x, y: box.floorY }
  ]);

  return {
    objects: [...backdrop.objects, ...box.objects, ...exit.objects, ...pickups, ...hatch, ...stairs.objects],
    camera: backdrop.camera,
    music,

    autoUnload: false,
    keepLoadedOnArrival: [],

    arrivals: {
      default: exit.arrival,
      fromBasement: stairs.arrival
    }
  };
}
