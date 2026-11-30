import { ColliderObject, CollisionStatus } from "#engine/game-objects";

import type { LoadedAnimation } from "#engine/animation";
import type { Game } from "#engine/game";
import type { PoolPointer } from "#engine/game-object-pool";

import type { StateValue } from "#engine/game-objects";
import type { GameObject } from "#engine/game-objects";
import type { DefaultGameObjectOptions, GameObjectOptions } from "#engine/game-objects";

import { PersonObject } from "#game/characters/person-object";

export interface DefaultFallingPlatformObjectOptions extends DefaultGameObjectOptions {
  show: LoadedAnimation;
  showBroken: LoadedAnimation;
  fallAfterSeconds?: number;
  maxStepHeight?: number;
}

export type FallingPlatformOptions = GameObjectOptions<DefaultFallingPlatformObjectOptions>;

export class FallingPlatformObject extends ColliderObject<FallingPlatformOptions> {
  override get redrawEvent() {
    return this.canvas.events.scene;
  }

  #triggered = false;

  override create(game: Game, poolPointer: PoolPointer, opts?: FallingPlatformOptions, snapshot?: StateValue) {
    let resolvedOptions = opts;

    if (opts != null) {
      resolvedOptions = {
        fallAfterSeconds: 0,
        maxStepHeight: 8,
        ...opts
      };
    }

    return super.create(game, poolPointer, resolvedOptions, snapshot);
  }

  override init() {
    this.#triggered = false;
    this.motion.toKinematic();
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
    if (this.#triggered || !(go instanceof PersonObject)) {
      return;
    }

    this.#triggered = true;

    const fallAfterSeconds = this.options.fallAfterSeconds!;

    if (fallAfterSeconds <= 0) {
      this.#fall();
      return;
    }

    let elapsed = 0;

    const stop = this.render.on(this.redrawEvent, ({ delta }) => {
      elapsed += delta;

      if (elapsed < fallAfterSeconds) {
        return;
      }

      stop();
      this.#fall();
    });
  }

  protected override onMove(status: number) {
    super.onMove(status);

    if (status & CollisionStatus.BottomCollision) {
      this.destroy();
    }
  }

  #fall() {
    this.play(this.options.showBroken);
    this.motion.toSolid();
    this.movement.follow({ path: [] });
    this.initPhysics();
  }
}
