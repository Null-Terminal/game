import { PhysicsObject } from "#engine/game-objects/physics-object";
import { CollisionBody, type CollisionShape } from "#engine/game-objects/collider-object/body";

import type { Game } from "#engine/game";
import type { PoolPointer } from "#engine/game-object-pool";
import type { GameObjectOptions, PlayableAnimation, StateValue } from "#engine/game-objects";

export { CollisionBody } from "#engine/game-objects/collider-object/body";

export class ColliderObject<T extends GameObjectOptions = GameObjectOptions> extends PhysicsObject<T> {
  readonly collision = new CollisionBody(this);

  override get redrawEvent() {
    return this.canvas.events.scene;
  }

  constructor() {
    super();
    this.status.events.sleepChange.on((sleeping) => this.collision.setSleeping(sleeping));
    this.registerAsk({ restOn: (actor, bounds) => this.collision.allowsRest(actor, bounds) });
  }

  init() {}

  override create(game: Game, poolPointer: PoolPointer, opts?: T, snapshot?: StateValue): T {
    const resolvedOptions = super.create(game, poolPointer, opts, snapshot);

    try {
      this.collision.mount();

    } catch (err) {
      this.destroy();
      throw err;
    }

    return resolvedOptions;
  }

  override destroy() {
    if (this.destroyed) {
      return;
    }

    this.collision.destroy();
    super.destroy();
  }

  override reindex(index: number) {
    super.reindex(index);
    this.collision.reindex(index);
  }

  override teleport(x: number, y: number) {
    super.teleport(x, y);
    this.collision.teleported();
  }

  override play(animation: PlayableAnimation) {
    super.play(animation);
    this.collision.geometryChanged();
  }

  protected addCollisionShape(shape: CollisionShape) {
    this.collision.addShape(shape);
  }

  protected override bindFlush() {
    this.collision.flush(this.canvas.delta);
  }

  protected override mountFlush() {
    // Статический коллайдер остаётся в дереве, пока его подписка на flush спит.
    // Переопределённый bindFlush может выполнять работу и у неподвижного объекта.
    if (this.bindFlush === ColliderObject.prototype.bindFlush) {
      this.collision.mountFlush();

    } else {
      super.mountFlush();
    }
  }

  protected override onMove(_status: number) {
    this.collision.moved();
  }
}
