import { World } from "#engine/game";
import { BackgroundObject, InteractObject } from "#engine/game-objects";
import { onUse, showHint, when } from "#engine/game-objects/visitors";

import type { LoadedAnimation } from "#engine/animation";
import type { WorldObjects } from "#engine/game";
import type { GameObjectVisitor } from "#engine/game-objects/visitors";
import type { BBoxTuple } from "#engine/rtree";

import { PersonObject } from "#game/characters/person-object";
import { isGrounded } from "#game/visitors/conditions";

import type { Ladder } from "#game/characters/person-object/motion/moves/ladder";
import type { ComponentOptions } from "#game/components/types";

interface LadderOptions extends ComponentOptions {
  // Спрайт одной секции лестницы
  show: LoadedAnimation;

  // Зона захвата лестницы у основания
  bbox: BBoxTuple;

  // Текст подсказки у основания
  label?: string;
}

export function createLadder(ladder: Ladder, opts: LadderOptions): WorldObjects {
  const { name, show, bbox: interactionBounds, label = "Взяться за лестницу" } = opts;
  const { bbox, scale } = fitSections(ladder, show);

  // На следующем шаге нажатие "вверх" позволит взяться за лестницу
  const offer: GameObjectVisitor = (_owner, actor) => {
    if (actor instanceof PersonObject) {
      actor.offerLadder(ladder);
    }
  };

  const grab = onUse((_owner, actor) => {
    if (actor instanceof PersonObject) {
      actor.grabLadder(ladder);
    }
  });

  const interact = when(isGrounded, showHint(label), offer, grab);

  return World.of([
    [BackgroundObject, {
      ...(name === undefined ? {} : { name }),
      show,
      bbox,
      effects: { scale }
    }],

    [InteractObject, { bbox: interactionBounds, visitors: [interact] }]
  ]);
}

// Подгоняем целое число секций под высоту лестницы, сохраняя пропорции спрайта
function fitSections(ladder: Ladder, show: LoadedAnimation) {
  const { centerX, bottomY, topY } = ladder;

  const height = topY - bottomY;
  const sections = Math.ceil(height / show.maxHeight);
  const scale = height / (sections * show.maxHeight);

  const halfWidth = Math.trunc(show.maxWidth * scale) / 2;
  const bbox: BBoxTuple = [centerX - halfWidth, bottomY, centerX + halfWidth, topY];

  return { bbox, scale };
}
