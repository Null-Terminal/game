import type { GameObject } from "#engine/game-objects/game-object";
import type { GameObjectVisitor } from "#engine/game-objects/visitors/types";

export function onUse(action: (owner: GameObject, actor: GameObject) => void | Promise<void>): GameObjectVisitor {
  const pending = new WeakMap<GameObject, AbortSignal>();

  return (owner, actor) => {
    if (pending.get(owner)?.aborted === false || actor.destroyed || actor.world !== owner.world) {
      return;
    }

    if (actor.ask.consumeInteraction?.(owner) === true) {
      void run(owner, actor);
    }
  };

  async function run(owner: GameObject, actor: GameObject) {
    const { world, abortSignal } = owner;
    pending.set(owner, abortSignal);

    try {
      const result = action(owner, actor);

      if (result != null) {
        await result;
      }

    } catch (error) {
      if (!world.destroyed) {
        console.error("Interaction failed", error);
      }

    } finally {
      if (pending.get(owner) === abortSignal) {
        pending.delete(owner);
      }
    }
  }
}
