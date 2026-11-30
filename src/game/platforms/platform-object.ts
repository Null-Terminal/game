import { ColliderObject } from "#engine/game-objects";

import type { Game } from "#engine/game";
import type { PoolPointer } from "#engine/game-object-pool";

import type { StateValue } from "#engine/game-objects";
import type { DefaultGameObjectOptions, GameObject, GameObjectOptions } from "#engine/game-objects";

import { ControlObject } from "#game/interactables/control-object";

export type PlatformOptions = GameObjectOptions<DefaultGameObjectOptions & {
  maxStepHeight?: number;
}>;

export class PlatformObject<T extends PlatformOptions = PlatformOptions> extends ColliderObject<T> {
  override init() {
    this.motion.toKinematic();
  }

  override create(game: Game, poolPointer: PoolPointer, opts?: T, snapshot?: StateValue): T {
    return super.create(game, poolPointer, {
      maxStepHeight: 8,
      ...opts
    } as T, snapshot);
  }

  override ask(go: GameObject, kind: "stepUp", height: number): boolean;
  override ask(go: GameObject, kind: string, opts?: unknown): boolean | null;
  override ask(go: GameObject, kind: string, opts?: unknown): boolean | null {
    if (kind !== "stepUp") {
      return super.ask(go, kind, opts);
    }

    return typeof opts === "number" && opts <= this.options.maxStepHeight!;
  }

  protected override onVisit(go: GameObject) {
    if (go instanceof ControlObject) {
      this.movement.togglePause();
    }
  }
}
