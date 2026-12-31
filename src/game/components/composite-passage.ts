import { World, enterArena } from "#engine/game";
import { InteractObject } from "#engine/game-objects";
import { playInteraction, whileHidden } from "#engine/game-objects/actions";
import { defaultHintSettings, onUse, showHint, when } from "#engine/game-objects/visitors";

import type { Animation, LoadedAnimation } from "#engine/animation";
import type { ArenaArrival, ArenaTransitionContext } from "#engine/game/arena";
import type { GameObject } from "#engine/game-objects";

import { isGrounded } from "#game/visitors/conditions";

import type { ArenaPassage, ArenaPassageOptions } from "#game/components/arena-passage";

interface CompositePassageOptions extends ArenaPassageOptions {
  // Ключ прохода в арене для проигрывания выхода при возврате
  key: string;

  // В исходном спрайте floor задаёт точку появления, interaction — зону для ног персонажа
  show: LoadedAnimation;

  // Анимации прохода вместе с персонажем
  enter: Animation;
  exit: Animation;

  // Отступ подсказки от верхнего края спрайта в пикселях
  hintGap?: number;
}

export function createCompositePassage(spawn: ArenaArrival["spawn"], opts: CompositePassageOptions): ArenaPassage {
  const { destination, arrivalName, key, name, show, enter, exit } = opts;
  const { label, hintGap = defaultHintSettings.gap } = opts;

  const origin = show.anchor("floor").originFrom(spawn);
  const [left, bottom, right, top] = show.anchor("interaction").boundsFrom(origin);

  function canEnter(owner: GameObject, actor: GameObject) {
    if (!isGrounded(owner, actor)) {
      return false;
    }

    const x = actor.x + actor.width / 2;
    return x >= left && x <= right && actor.y >= bottom && actor.y <= top;
  }

  const transition = enterArena(destination, {
    arrivalName,
    beforeLeave: ({ owner, actor }) => playInteraction(owner, actor, enter)
  });

  // После анимации персонаж остаётся скрытым до загрузки следующей арены
  const use = onUse((owner, actor) => whileHidden(actor, () => transition(owner, actor)));
  const interact = label === undefined ? when(canEnter, use) : when(canEnter, showHint(label, { gap: hintGap }), use);

  const objects = World.of([[InteractObject, {
    ...(name === undefined ? {} : { name }),
    key,
    ...origin,
    show,
    visitors: [interact]
  }]]);

  async function afterEnter({ arena, actor }: ArenaTransitionContext) {
    const passage = arena.getObjectByKey(key);

    if (passage != null) {
      await playInteraction(passage, actor, exit);
    }
  }

  return { objects, arrival: { spawn, afterEnter } };
}
