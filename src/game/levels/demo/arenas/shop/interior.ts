import { World } from "#engine/game";
import { BackgroundObject } from "#engine/game-objects";

import type { ArenaDefinition, ArenaRef } from "#engine/game";

import { PickupObject } from "#game/interactables/pickup-object";
import { createDoor, worldAnchor } from "#game/levels/demo/arenas/shop/door";
import { shopInteriorConfig } from "#game/levels/demo/arenas/shop/interior/config";
import { createRoom } from "#game/levels/demo/arenas/shop/room";

import type { PickupKind, PickupOptions } from "#game/interactables/pickup-object";

const shopLoot: { kind: PickupKind; anchor: string }[] = [
  { kind: "fuel", anchor: "fuelByCrate" },
  { kind: "medkit", anchor: "medkitByShelf" },
  { kind: "fuel", anchor: "fuelByCounter" },
  { kind: "medkit", anchor: "medkitByWall" }
];

export async function createShop(street: ArenaRef, basement: ArenaRef): Promise<ArenaDefinition> {
  const [{ shopInterior }, { basementHatch }] = await Promise.all([
    import("#game/sprites/buildings/shop-interior"),
    import("#game/sprites/buildings/basement-hatch")
  ]);

  const { origin, floorY, objects, cameraFocus } = createRoom(shopInterior, "Интерьер магазина", "Пол магазина");
  const exit = createDoor(shopInterior, origin, {
    destination: street, name: "Выход из магазина", label: "Выйти на улицу", floorY
  });

  const hatchAnchor = worldAnchor(shopInterior, "basementHatch", origin);
  const hatchFloor = worldAnchor(basementHatch, "floor", origin);
  const hatchPosition = { x: hatchAnchor.x, y: hatchAnchor.y - hatchFloor.y };
  const hatch = createDoor(basementHatch, hatchPosition, {
    destination: basement, name: "Лестница в подвал", label: "Спуститься в подвал", floorY
  });

  const loot = shopLoot.map(({ kind, anchor }): [typeof PickupObject, PickupOptions] => [
    PickupObject,
    { kind, stateKey: anchor, x: worldAnchor(shopInterior, anchor, origin).x, y: floorY }
  ]);

  const details = World.of([
    [BackgroundObject, { show: basementHatch, ...hatchPosition }]
  ]);

  return {
    objects: [...objects, ...exit.objects, ...loot, ...details, ...hatch.objects],
    music: shopInteriorConfig.music,

    autoUnload: false,

    arrivals: {
      default: { spawn: exit.spawn, cameraFocus },
      fromBasement: { spawn: hatch.spawn, cameraFocus }
    }
  };
}
