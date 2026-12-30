import type { ArenaEntranceOptions, ArenaRef } from "#engine/game";
import type { GameObject } from "#engine/game-objects";

export function enterArena(destination: ArenaRef, opts: string | ArenaEntranceOptions = {}) {
  const { arrivalName, beforeLeave } = typeof opts === "string" ? { arrivalName: opts } : opts;

  return async (owner: GameObject, actor: GameObject) => {
    if (owner.arena == null) {
      return;
    }

    await owner.arena.transitionTo(destination, actor, {
      arrivalName,
      signal: owner.abortSignal,
      ...(beforeLeave && { beforeLeave: (context) => beforeLeave({ ...context, owner }) })
    });
  };
}
