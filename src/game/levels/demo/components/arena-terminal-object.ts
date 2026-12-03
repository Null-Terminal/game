import type { Arena, ArenaSource, World } from "#engine/game";
import type { GameObject } from "#engine/game-objects";

import { ControlObject } from "#game/interactables/control-object";

import type { ControlOptions } from "#game/interactables/control-object";

type ArenaTerminalOptions = ControlOptions & { arenaSource: ArenaSource };

export class ArenaTerminalObject extends ControlObject<ArenaTerminalOptions> {
  #arena: Arena | null = null;
  #pending = Promise.resolve();
  #generation = 0;

  override destroy() {
    if (this.destroyed) {
      return;
    }

    const arena = this.#arena;

    this.#arena = null;
    this.#generation++;

    try {
      super.destroy();

    } finally {
      if (arena != null && !arena.world.destroyed) {
        this.#pending = this.#pending
          .then(() => arena.world.arenas.destroyArena(arena))
          .catch((err: unknown) => console.error(`${this.constructor.name}: arena destroy failed`, err));
      }
    }
  }

  protected override onVisit(go: GameObject) {
    const wasActive = this.active;
    super.onVisit(go);

    if (this.active !== wasActive) {
      this.#queueSync();
    }
  }

  #queueSync() {
    const { world } = this;
    const generation = this.#generation;

    this.#pending = this.#pending.then(() => {
      if (generation !== this.#generation) {
        return;
      }

      return this.#syncArena(world, generation);
    }).catch((err: unknown) => {
      if (generation === this.#generation && !this.destroyed && !world.destroyed) {
        console.error(`${this.constructor.name}: arena transition failed`, err);
      }
    });
  }

  async #syncArena(world: World, generation: number) {
    if (world.destroyed) {
      return;
    }

    if (this.destroyed || !this.active) {
      if (this.#arena?.loaded) {
        await world.arenas.unloadArena(this.#arena);
      }

      return;
    }

    if (this.#arena != null) {
      if (this.#arena.unloaded) {
        await world.arenas.restoreArena(this.#arena);
      }

      return;
    }

    const arena = await world.arenas.loadArena(this.options.arenaSource);

    if (generation !== this.#generation || this.destroyed || !this.active) {
      if (generation !== this.#generation || this.destroyed) {
        await world.arenas.destroyArena(arena);

      } else {
        this.#arena = arena;
        await world.arenas.unloadArena(arena);
      }

    } else {
      this.#arena = arena;
    }
  }
}
