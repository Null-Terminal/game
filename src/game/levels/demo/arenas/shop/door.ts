import { World, enterArena } from "#engine/game";
import { InteractObject } from "#engine/game-objects";
import { onUse, showHint } from "#engine/game-objects/visitors";

import type { LoadedAnimation } from "#engine/animation";
import type { ArenaRef } from "#engine/game";

export function createDoor(
  animation: LoadedAnimation,
  origin: { x: number; y: number },
  { destination, name, label, floorY, anchor = "door", arrivalName }: {
    destination: ArenaRef;
    name: string;
    label: string;
    floorY?: number;
    anchor?: string;
    arrivalName?: string;
  }
) {
  const topLeft = worldAnchor(animation, `${anchor}TopLeft`, origin);
  const bottomRight = worldAnchor(animation, `${anchor}BottomRight`, origin);
  const bottom = floorY ?? bottomRight.y;

  return {
    spawn: { x: (topLeft.x + bottomRight.x) / 2, y: bottom },
    objects: World.of([[InteractObject, {
      name,
      bbox: [topLeft.x, bottom, bottomRight.x, topLeft.y],
      visitors: [showHint(label), onUse(enterArena(destination, arrivalName))]
    }]])
  };
}

export function worldAnchor(animation: LoadedAnimation, name: string, origin: { x: number; y: number }) {
  const frame = animation.animation.at(0);
  const anchor = frame?.anchors?.[name];

  if (frame == null || anchor == null) {
    throw new Error(`Missing shop sprite anchor "${name}"`);
  }

  return {
    x: origin.x + anchor.x * animation.scale,
    y: origin.y + (frame.height - anchor.y) * animation.scale
  };
}
