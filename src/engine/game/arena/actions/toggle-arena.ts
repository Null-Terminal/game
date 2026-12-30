import type { Arena, ArenaRef, ArenaSource } from "#engine/game";
import type { GameObject } from "#engine/game-objects";

type ArenaToggleAction = (owner: GameObject & { readonly active: boolean }) => Promise<void>;

export function toggleArena(source: ArenaRef | ArenaSource): ArenaToggleAction {
  const owned = new WeakMap<GameObject, Arena>();

  return async (owner) => {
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
        void world.arenas.destroyArena(loaded).catch((err: unknown) => {
          if (!world.destroyed) {
            console.error("Owned arena cleanup failed", err);
          }
        });
      }
    });
  };
}
