import { ColliderObject, CollisionStatus } from "#engine/game-objects";

import type { LoadedAnimation } from "#engine/animation";
import type { Game } from "#engine/game";
import type { PoolPointer } from "#engine/game-object-pool";

import type { StateValue } from "#engine/game-objects";
import type { GameObject } from "#engine/game-objects";
import type { DefaultGameObjectOptions, GameObjectOptions } from "#engine/game-objects";

import { PersonObject } from "#game/characters/person-object";
import { PlankFragmentsObject } from "#game/platforms/falling-platform-object/fragments";

import type { PlankFragmentEffects } from "#game/platforms/falling-platform-object/fragments";

export interface DefaultFallingPlatformObjectOptions extends DefaultGameObjectOptions {
  show: LoadedAnimation;
  showBroken: LoadedAnimation;
  showCrushed: LoadedAnimation;
  brokenFragments?: Partial<PlankFragmentEffects>;
  crushedFragments?: Partial<PlankFragmentEffects>;
  fallAfterSeconds?: number;
  maxStepHeight?: number;
  minCrushSpeed?: number;
  minLandingCrushSpeed?: number;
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
        minCrushSpeed: 450,
        minLandingCrushSpeed: 800,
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

  protected override onVisit(go: GameObject, status?: CollisionStatus, impactSpeed?: number) {
    if (!(go instanceof PersonObject)) {
      return;
    }

    if (status === CollisionStatus.TopCollision) {
      if (go.isJetpackThrustActive && impactSpeed != null && impactSpeed >= this.options.minCrushSpeed!) {
        this.#break("crushed");
      }

      return;
    }

    if (status !== CollisionStatus.BottomCollision) {
      return;
    }

    if (impactSpeed != null && impactSpeed >= this.options.minLandingCrushSpeed!) {
      this.#break("crushed");
      return;
    }

    if (this.#triggered) {
      return;
    }

    this.#triggered = true;

    const fallAfterSeconds = this.options.fallAfterSeconds!;

    if (fallAfterSeconds <= 0) {
      this.#break("split");
      return;
    }

    let elapsed = 0;

    const stop = this.render.on(this.redrawEvent, ({ delta }) => {
      elapsed += delta;

      if (elapsed < fallAfterSeconds) {
        return;
      }

      stop();
      this.#break("split");
    });
  }

  #break(mode: "split" | "crushed") {
    const { x, y, width, height, arena, world } = this;
    const { showBroken, showCrushed, brokenFragments, crushedFragments } = this.options;
    const split = mode === "split";

    const opts = {
      bbox: [x, y, x + width, y + height] as const,
      animation: split ? showBroken : showCrushed,
      fadeDuration: 90,
      dropAcceleration: split ? 560 : 0,
      ...(split ? brokenFragments : crushedFragments),
      sleep: false,
      keepArenaLoaded: false
    };

    if (arena == null) {
      world.createObject(PlankFragmentsObject, opts);

    } else {
      arena.createObject(PlankFragmentsObject, opts);
    }

    this.destroy();
  }
}
