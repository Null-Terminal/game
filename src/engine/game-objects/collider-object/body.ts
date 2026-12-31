import type { Subscription } from "#lib/event-emitter";

import { LoadedAnimation } from "#engine/animation";
import { ifAlive } from "#engine/game-objects/decorators";
import { ServantObject } from "#engine/game-objects/servant-object";

import type { GameObject } from "#engine/game-objects/game-object";
import type { ColliderObject } from "#engine/game-objects/collider-object";
import type { BBoxTuple, RTree, RTreeEntry } from "#engine/rtree";

export type CollisionShape = () => BBoxTuple | null;

enum Kind {
  // Твёрдое препятствие для движения других объектов
  Solid,

  // Область, вызывающая взаимодействие при контакте
  Interact,
}

enum Mode {
  // Коллайдер хранится в постоянном дереве
  Static,

  // Коллайдер обновляется в дереве каждый кадр
  Dynamic,
}

export class CollisionBody extends ServantObject<ColliderObject> {
  static readonly Kind = Kind;

  // Время простоя перед возвратом в статическое дерево
  static readonly IDLE_SECONDS = 1;

  get kind() {
    return this.#kind;
  }

  readonly #shapes: CollisionShape[] = [];
  readonly #entries: (RTreeEntry | null)[] = [];

  #kind = Kind.Solid;
  #mode = Mode.Static;

  #lastX = 0;
  #lastY = 0;
  #idleSeconds = 0;

  #moved = false;
  #mounted = false;
  #sleeping = false;
  #flushSubscription: Subscription | null = null;

  get #staticTree(): RTree {
    return this.#kind === Kind.Solid ? this.go.world.statics : this.go.world.staticInteracts;
  }

  get #dynamicTree(): RTree {
    return this.#kind === Kind.Solid ? this.go.world.dynamics : this.go.world.dynamicInteracts;
  }

  get #shouldSyncStatic() {
    return this.#mounted &&
      this.#mode === Mode.Static &&
      (!this.#sleeping || this.#entries[0] != null);
  }

  constructor(go: ColliderObject) {
    super(go);
  }

  toSolid() {
    this.#set(Kind.Solid);
  }

  toInteract() {
    this.#set(Kind.Interact);
  }

  allowsRest(rider: GameObject, bounds: Readonly<BBoxTuple>): boolean | null {
    if (!this.#mounted || this.#sleeping || this.#kind !== Kind.Solid) {
      return false;
    }

    const { go } = this;

    if (this.#mode !== Mode.Static || this.#shapes.length !== 0 || go.x !== go.prevX || go.y !== go.prevY) {
      return null;
    }

    const entry = this.#entries[0];

    if (entry == null) {
      return false;
    }

    const left = Math.fround(entry[2]);
    const bottom = Math.fround(entry[3]);
    const right = Math.fround(entry[4]);
    const top = Math.fround(entry[5]);

    if (left !== bounds[0] || bottom !== bounds[1] || right !== bounds[2] || top !== bounds[3]) {
      return false;
    }

    const overlap = Math.min(rider.x + rider.width, right) - Math.max(rider.x, left);
    const queryY = rider.y - 1;

    return overlap > 0 && queryY < top && queryY + rider.height > bottom;
  }

  @ifAlive
  addShape(shape: CollisionShape) {
    this.#shapes.push(shape);
    this.#entries.push(null);
    this.geometryChanged();
  }

  mount() {
    const { go } = this;

    if (!(go.width > 0 && go.height > 0)) {
      throw new RangeError(`${go.name}.create: collision needs width and height`);
    }

    this.revive();

    this.#lastX = go.x;
    this.#lastY = go.y;

    this.#entries.unshift(null);
    this.#mounted = true;

    if (!this.#sleeping) {
      this.#syncStatic();
    }
  }

  mountFlush() {
    const { go } = this;

    this.#flushSubscription = go.redrawEvent.flush?.on(() => this.flush(go.canvas.delta)) ?? null;

    // Коллайдер начинает в статическом режиме, flush понадобится при движении
    this.#flushSubscription?.sleep();
  }

  moved() {
    const { go } = this;

    if (!this.#mounted) {
      return;
    }

    if (go.x === this.#lastX && go.y === this.#lastY) {
      return;
    }

    this.#lastX = go.x;
    this.#lastY = go.y;

    this.#idleSeconds = 0;
    this.#moved = true;

    if (this.#mode === Mode.Static) {
      this.#removeStatic();
      this.#mode = Mode.Dynamic;

      if (!this.#sleeping) {
        this.#flushSubscription?.wake();
      }
    }
  }

  teleported() {
    const { go } = this;
    this.#lastX = go.x;
    this.#lastY = go.y;
    this.geometryChanged();
  }

  geometryChanged() {
    if (this.#shouldSyncStatic) {
      this.#syncStatic();
    }
  }

  setSleeping(sleeping: boolean) {
    if (this.#sleeping === sleeping) {
      return;
    }

    this.#sleeping = sleeping;

    if (sleeping) {
      this.#flushSubscription?.sleep();

    } else if (this.#mode === Mode.Dynamic) {
      this.#flushSubscription?.wake();

    } else if (this.#mounted && this.#entries[0] == null) {
      this.#syncStatic();
    }
  }

  flush(delta: number) {
    if (!this.#mounted || this.#mode === Mode.Static || this.#sleeping) {
      return;
    }

    this.#idleSeconds = this.#moved ? 0 : this.#idleSeconds + delta;
    this.#moved = false;

    if (this.#idleSeconds >= CollisionBody.IDLE_SECONDS) {
      this.#mode = Mode.Static;
      this.#flushSubscription?.sleep();
      this.#syncStatic();
      return;
    }

    const tree = this.#dynamicTree;
    this.#insertBody(tree);

    for (const shape of this.#shapes) {
      const bounds = shape();

      if (bounds != null) {
        tree.insert(...this.go.poolPointer, ...bounds);
      }
    }
  }

  reindex(index: number) {
    if (this.#mode !== Mode.Static) {
      return;
    }

    const tree = this.#staticTree;

    for (const entry of this.#entries) {
      if (entry != null && entry[1] !== index && tree.reindex(...entry, index)) {
        entry[1] = index;
      }
    }
  }

  override destroy() {
    if (this.destroyed) {
      return;
    }

    this.#flushSubscription?.dispose();
    this.#flushSubscription = null;

    super.destroy();
    this.#removeStatic();

    this.#shapes.length = 0;
    this.#entries.length = 0;

    this.#kind = Kind.Solid;
    this.#mode = Mode.Static;
    this.#idleSeconds = 0;

    this.#moved = false;
    this.#mounted = false;
    this.#sleeping = false;
  }

  @ifAlive
  #set(kind: Kind) {
    if (this.#kind === kind) {
      return;
    }

    const syncStatic = this.#shouldSyncStatic;

    if (syncStatic) {
      this.#removeStatic();
    }

    this.#kind = kind;

    if (syncStatic) {
      this.#syncStatic();
    }
  }

  #syncStatic() {
    const { go } = this;

    const tree = this.#staticTree;
    const entries = this.#entries;

    this.#insertBody(tree);

    for (let index = 0; index < this.#shapes.length; index++) {
      const previous = entries[index + 1];
      const bounds = this.#shapes[index]!();

      // Пропускаем kind и index перед координатами в записи R-дерева
      const SKIP = 2;

      const sameBounds = previous != null && bounds != null &&
        previous[SKIP + 0] === bounds[0] &&
        previous[SKIP + 1] === bounds[1] &&
        previous[SKIP + 2] === bounds[2] &&
        previous[SKIP + 3] === bounds[3];

      if (sameBounds) {
        continue;
      }

      if (previous != null) {
        tree.remove(...previous);
        entries[index + 1] = null;
      }

      if (bounds != null) {
        tree.insert(...go.poolPointer, ...bounds);
        entries[index + 1] = [...go.poolPointer, ...bounds];
      }
    }
  }

  #insertBody(tree: RTree) {
    const { go } = this;

    const ptr = go.poolPointer;
    const animation = go.animation.source;

    let minX = go.left;
    let minY = go.bottom;
    let maxX = go.right;
    let maxY = go.top;

    if (animation instanceof LoadedAnimation && animation.collisionBounds != null) {
      const bounds = animation.collisionBounds;
      const scale = animation.scale * go.effects.scale;

      const width = animation.maxWidth * go.effects.scale;
      const height = animation.maxHeight * go.effects.scale;

      const leftInset = bounds.x * scale;
      const rightInset = width - (bounds.x + bounds.width) * scale;

      const topInset = bounds.y * scale;
      const bottomInset = height - (bounds.y + bounds.height) * scale;

      minX += leftInset;
      maxX -= rightInset;
      minY += bottomInset;
      maxY -= topInset;
    }

    const previous = this.#entries[0];

    if (previous != null) {
      if (
        previous[2] === minX && previous[3] === minY &&
        previous[4] === maxX && previous[5] === maxY
      ) {
        return;
      }

      tree.remove(...previous);
    }

    tree.insert(ptr[0], ptr[1], minX, minY, maxX, maxY);

    if (this.#mode === Mode.Static) {
      this.#entries[0] = [ptr[0], ptr[1], minX, minY, maxX, maxY];
    }
  }

  #removeStatic() {
    const tree = this.#staticTree;
    const entries = this.#entries;

    for (let index = 0; index < entries.length; index++) {
      const entry = entries[index];

      if (entry != null) {
        tree.remove(...entry);
        entries[index] = null;
      }
    }
  }
}
