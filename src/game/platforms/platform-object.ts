import { ColliderObject, CollisionMode } from "#engine/game-objects";

import type { Game } from "#engine/game";
import type { PoolPointer } from "#engine/game-object-pool";

import type { StateValue } from "#engine/game-objects";
import type { DefaultGameObjectOptions, GameObject, GameObjectOptions } from "#engine/game-objects";

import { ControlObject } from "#game/interactables/control-object";

export type PlatformOptions = GameObjectOptions<DefaultGameObjectOptions & {
  maxStepHeight?: number;
  collision?: CollisionMode;
}>;

export class PlatformObject<T extends PlatformOptions = PlatformOptions> extends ColliderObject<T> {
  constructor() {
    super();

    this.registerAsk({
      stepUp: (_actor, height) => height <= this.options.maxStepHeight!,
      collisionMode: () => this.options.collision ?? CollisionMode.Solid
    });
  }

  override init() {
    this.motion.toKinematic();
  }

  override create(game: Game, poolPointer: PoolPointer, opts?: T, snapshot?: StateValue): T {
    return super.create(game, poolPointer, {
      maxStepHeight: 8,
      ...opts
    } as T, snapshot);
  }

  protected override onVisit(actor: GameObject) {
    if (actor instanceof ControlObject) {
      this.movement.togglePause();
    }
  }
}
