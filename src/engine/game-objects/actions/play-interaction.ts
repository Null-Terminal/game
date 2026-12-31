import { whileHidden } from "#engine/game-objects/actions/while-hidden";

import type { Animation } from "#engine/animation";
import type { GameObject } from "#engine/game-objects/game-object";

// На время взаимодействия спрайт владельца изображает обоих участников
export async function playInteraction(owner: GameObject, actor: GameObject, animation: Animation): Promise<boolean> {
  if (owner.destroyed || actor.destroyed || owner === actor) {
    return false;
  }

  const { abortSignal: ownerSignal } = owner;
  const { abortSignal: actorSignal } = actor;

  const previous = owner.animation.looping;

  const cancel = () => {
    if (!ownerSignal.aborted && owner.animation.nowPlaying === animation) {
      owner.animation.stop();
    }
  };

  actorSignal.addEventListener("abort", cancel);

  try {
    const completed = await whileHidden(actor, () => owner.animation.playOnce(animation));
    return completed && !ownerSignal.aborted && !actorSignal.aborted;

  } finally {
    actorSignal.removeEventListener("abort", cancel);
    const current = owner.animation.nowPlaying;

    if (!ownerSignal.aborted && (current === animation || current == null)) {
      if (previous != null) {
        owner.animation.play(previous);

      } else {
        owner.animation.stop();
      }
    }
  }
}
