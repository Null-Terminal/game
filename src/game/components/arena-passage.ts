import { World, enterArena } from "#engine/game";
import { InteractObject } from "#engine/game-objects";
import { onUse, showHint, when } from "#engine/game-objects/visitors";

import type { Animation } from "#engine/animation";
import type { ArenaRef } from "#engine/game";
import type { BBoxTuple } from "#engine/rtree";

import { isGrounded } from "#game/visitors/conditions";

import type { ComponentOptions } from "#game/components/types";

export interface ArenaPassageOptions extends ComponentOptions {
  // Арена, в которую ведёт проход
  destination: ArenaRef;

  // Имя точки прибытия в целевой арене, по умолчанию "default"
  arrivalName?: string;

  // Текст подсказки для игрока
  label?: string;
}

export function createArenaPassage(bbox: BBoxTuple, opts: ArenaPassageOptions, animate: (centerX: number) => Animation) {
  const { destination, name, show, label, arrivalName } = opts;
  const [left, bottom, right] = bbox;

  const spawn = { x: (left + right) / 2, y: bottom };
  const entry = animate(spawn.x);

  const enter = enterArena(destination, {
    arrivalName,
    beforeLeave: ({ actor }) => actor.animation.playOnce(entry)
  });

  const use = onUse(enter);
  const interact = label === undefined ? when(isGrounded, use) : when(isGrounded, showHint(label), use);

  const objects = World.of([[InteractObject, {
    ...(name === undefined ? {} : { name }),
    ...(show === undefined ? {} : { show }),
    bbox,
    visitors: [interact]
  }]]);

  return { objects, arrival: { spawn } };
}
