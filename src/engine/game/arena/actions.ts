import { PhysicsObject } from "#engine/game-objects/physics-object";

import type { Arena } from "#engine/game/arena/arena";
import type { ArenaRef, ArenaSource } from "#engine/game/arena/types";
import type { World } from "#engine/game/world";
import type { GameObject } from "#engine/game-objects";
import type { GameObjectVisitor } from "#engine/game-objects/visitors";

export function enterArena(destination: ArenaRef, arrivalName?: string) {
  return (owner: GameObject, actor: GameObject) =>
    actor instanceof PhysicsObject ? owner.arena?.transitionTo(destination, actor, arrivalName) : undefined;
}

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
    void world.arenas.loadArena(destination).catch((error: unknown) => {
      if (!world.destroyed) {
        console.error("Arena preload failed", error);
      }
    }).finally(() => pending.delete(world));
  };
}

export function toggleArena(source: ArenaRef | ArenaSource) {
  const owned = new WeakMap<GameObject, Arena>();

  return async (owner: GameObject & { readonly active: boolean }) => {
    const { world, abortSignal } = owner;

    if (typeof source !== "function") {
      if (owner.active) {
        await world.arenas.loadArena(source);

      } else {
        const arena = world.arenas.getByRef(source);

        if (arena?.loaded) {
          await world.arenas.unloadArena(arena);
        }
      }

      return;
    }

    const arena = owned.get(owner);

    if (!owner.active) {
      if (arena?.loaded) {
        await world.arenas.unloadArena(arena);
      }

      return;
    }

    if (arena != null) {
      if (arena.unloaded) {
        await world.arenas.restoreArena(arena);
      }

      return;
    }

    const loaded = await world.arenas.loadArena(source);

    if (abortSignal.aborted) {
      if (!world.destroyed) {
        await world.arenas.destroyArena(loaded);
      }

      return;
    }

    owned.set(owner, loaded);
    owner.onDestroy(() => {
      owned.delete(owner);

      if (!world.destroyed && !loaded.destroyed) {
        void world.arenas.destroyArena(loaded).catch((error: unknown) => {
          if (!world.destroyed) {
            console.error("Owned arena cleanup failed", error);
          }
        });
      }
    });
  };
}
