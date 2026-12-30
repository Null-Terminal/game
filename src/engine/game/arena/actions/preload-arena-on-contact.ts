import type { ArenaRef, World } from "#engine/game";
import type { GameObject, GameObjectVisitor } from "#engine/game-objects";

export function preloadArenaOnContact(
  destination: ArenaRef,
  acceptsActor?: (actor: GameObject) => boolean
): GameObjectVisitor {
  const pending = new WeakSet<World>();

  return (owner, actor) => {
    const { world } = owner;

    if (acceptsActor?.(actor) === false || pending.has(world) || world.arenas.getByRef(destination)?.loaded) {
      return;
    }

    pending.add(world);

    void world.arenas.loadArena(destination).catch((err: unknown) => {
      if (!world.destroyed) {
        console.error("Arena preload failed", err);
      }
    }).finally(() => pending.delete(world));
  };
}
