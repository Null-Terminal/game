import { cast } from "#utils/cast";

import { Destroyable } from "#lib/destroyable";

import { LoadedAnimation } from "#engine/animation";
import { RTree, type RTreeEntry, type RTreePredicate, type RTreePublicNode } from "#engine/rtree";
import { GameObjectPool, type PoolPointer } from "#engine/game-object-pool";
import { Arenas } from "#engine/game/arena";

import type { Game, RenderCanvas } from "#engine/game";
import type { GameObject, CreateOptionsOf } from "#engine/game-objects";

import type * as t from "#engine/game/world/types";

export type * from "#engine/game/world/types";
export type * from "#engine/game/arena";

export { Arena, Arenas } from "#engine/game/arena";

export class World extends Destroyable {
  static of<const T extends [new (...args: any[]) => GameObject, object?][]>(entries: {
    [I in keyof T]: T[I] extends [
        infer C extends new (...args: any[]) => GameObject,
        ...any
      ]
      ? [C, CreateOptionsOf<C>?]
      : T[I]
  }): T {
    return entries as T;
  }

  readonly options: t.WorldOptions;

  readonly statics = new RTree();
  readonly dynamics = new RTree();

  readonly staticInteracts = new RTree();
  readonly dynamicInteracts = new RTree();

  readonly objects = new GameObjectPool(this);

  get game(): Game {
    if (this.#game == null) {
      throw new Error(`${this.constructor.name}: not mounted`);
    }

    return this.#game;
  }

  get canvas(): RenderCanvas {
    return this.game.canvas;
  }

  get arenas(): Arenas {
    if (this.#arenas == null) {
      throw new Error(`${this.constructor.name}.arenas: world is not mounted`);
    }

    return this.#arenas;
  }

  #game?: Game;
  #arenas: Arenas | null = null;
  readonly #persistentObjectsByKey = new Map<string, GameObject | null>();

  constructor(opts: t.WorldOptions) {
    super();
    this.options = opts;
  }

  async mount(game: Game) {
    if (this.#game != null) {
      throw new Error(`${this.constructor.name}.mount: already mounted`);
    }

    this.#game = game;

    const declaredArenas = this.options.arenas ?? Arenas.declare({});
    this.#arenas = declaredArenas.create(this);

    const subscription = this.canvas.events.beforeRender.on(({ now }) => {
      this.dynamics.clear();
      this.dynamicInteracts.clear();
      game.sleep.tick(now);
      this.arenas.flush();
      this.arenas.checkAutoUnload(now);
    });

    this.onDestroy(subscription);

    for (const [go, opts] of this.options.persistentObjects) {
      this.createPersistentObject(go, opts);
    }

    await this.#arenas.preload();
  }

  override destroy() {
    if (this.destroyed) {
      return;
    }

    const errors: unknown[] = [];

    try {
      super.destroy();

    } catch (err) {
      errors.push(err);
    }

    try {
      this.#arenas?.destroy();

    } catch (err) {
      errors.push(err);
    }

    try {
      this.objects.destroy();

    } catch (err) {
      errors.push(err);

    } finally {
      this.#persistentObjectsByKey.clear();
    }

    if (errors.length === 1) {
      throw errors[0];
    }

    if (errors.length > 1) {
      throw new AggregateError(errors, `${this.constructor.name}.destroy: cleanup failed`);
    }
  }

  createPersistentObject(go: t.WorldObject[0], opts?: t.WorldObject[1]): PoolPointer {
    const key = opts?.key;

    if (key == null) {
      return this.objects.add(go, this.game, opts);
    }

    const objects = this.#persistentObjectsByKey;

    if (key === "" || objects.has(key)) {
      throw new Error(`${this.constructor.name}.createPersistentObject: invalid or duplicate key "${key}"`);
    }

    // Резервируем ключ до создания дочерних объектов и вызова init
    objects.set(key, null);

    try {
      const pointer = this.objects.add(go, this.game, opts);
      const object = this.objects.get(...pointer)!;

      objects.set(key, object);
      object.onDestroy(() => objects.delete(key));

      return pointer;

    } catch (err) {
      objects.delete(key);
      throw err;
    }
  }

  getPersistentObjectByKey(key: string): GameObject | null {
    return this.#persistentObjectsByKey.get(key) ?? null;
  }

  addToWorld(go: GameObject, world: RTree): void;
  addToWorld(go: GameObject, world: RTree, previous: RTreeEntry | null): RTreeEntry;
  addToWorld(go: GameObject, world: RTree, previous?: RTreeEntry | null): RTreeEntry | void {
    const ptr = go.poolPointer;
    const animation = go.nowPlaying;

    let minX = go.x;
    let minY = go.y;
    let maxX = go.x + go.width || Infinity;
    let maxY = go.y + go.height || Infinity;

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

    if (previous != null) {
      if (
        previous[2] === minX && previous[3] === minY &&
        previous[4] === maxX && previous[5] === maxY
      ) {
        return previous;
      }

      world.remove(...previous);
    }

    world.insert(ptr[0], ptr[1], minX, minY, maxX, maxY);

    if (previous !== undefined) {
      return [ptr[0], ptr[1], minX, minY, maxX, maxY];
    }
  }

  hasCollision(
    minX: number,
    minY: number,
    maxX: number,
    maxY: number,
    exclude?: GameObject,
    accept?: t.CollisionPredicate
  ): boolean {
    const x1 = minX - 1, x2 = maxX + 1;
    const y1 = minY - 1, y2 = maxY + 1;

    const pred = this.#getCollisionPredicate(minX, minY, maxX, maxY, exclude, accept);

    if (this.dynamics.searchFirst(x1, y1, x2, y2, pred) == null) {
      return this.statics.searchFirst(x1, y1, x2, y2, pred) != null;
    }

    return true;
  }

  findBestCollision(
    minX: number,
    minY: number,
    maxX: number,
    maxY: number,
    score: t.CollisionScore,
    exclude?: GameObject
  ): t.Collision | null {
    const x1 = minX - 1, x2 = maxX + 1;
    const y1 = minY - 1, y2 = maxY + 1;

    const pred = this.#getCollisionPredicate(minX, minY, maxX, maxY, exclude);

    const rank = (node: RTreePublicNode) => {
      if (!pred(node)) {
        return Infinity;
      }

      const object = this.objects.get(node.pointer[0], node.pointer[1])!;
      return score(node.bbox, object);
    };

    const dynamic = this.dynamics.searchBest(x1, y1, x2, y2, rank);
    const stationary = this.statics.searchBest(x1, y1, x2, y2, rank);

    let collision = dynamic;

    if (stationary != null) {
      const stationaryIsBetter = collision == null || rank(stationary) < rank(collision);

      if (stationaryIsBetter) {
        collision = stationary;
      }
    }

    return collision == null ? null : this.#collisionMapper(collision);
  }

  findInteractCollisions(minX: number, minY: number, maxX: number, maxY: number, exclude?: GameObject): readonly t.Collision[] {
    const x1 = minX - 1, x2 = maxX + 1;
    const y1 = minY - 1, y2 = maxY + 1;

    const pred = this.#getCollisionPredicate(minX, minY, maxX, maxY, exclude);

    const dynamicCollisions = this.dynamicInteracts.search(x1, y1, x2, y2, pred);
    const staticCollisions = this.staticInteracts.search(x1, y1, x2, y2, pred);

    if (dynamicCollisions.length === 0 && staticCollisions.length === 0) {
      return cast(dynamicCollisions);
    }

    return dynamicCollisions.concat(staticCollisions).map(this.#collisionMapper);
  }

  findCollisions(
    minX: number,
    minY: number,
    maxX: number,
    maxY: number,
    exclude?: GameObject,
    accept?: t.CollisionPredicate
  ): readonly t.Collision[] {
    const x1 = minX - 1, x2 = maxX + 1;
    const y1 = minY - 1, y2 = maxY + 1;

    const pred = this.#getCollisionPredicate(minX, minY, maxX, maxY, exclude, accept);

    const dynamicCollisions = this.dynamics.search(x1, y1, x2, y2, pred);
    const staticCollisions = this.statics.search(x1, y1, x2, y2, pred);

    if (dynamicCollisions.length === 0 && staticCollisions.length === 0) {
      return cast(dynamicCollisions);
    }

    return dynamicCollisions.concat(staticCollisions).map(this.#collisionMapper);
  }

  #getCollisionPredicate(
    minX: number,
    minY: number,
    maxX: number,
    maxY: number,
    exclude?: GameObject,
    accept?: t.CollisionPredicate
  ): RTreePredicate {
    return ({ bbox, pointer: [kind, i] }) => {
      if (!(maxX > bbox[0] && minX < bbox[2] && maxY > bbox[1] && minY < bbox[3])) {
        return false;
      }

      const object = this.objects.get(kind, i);

      if (object == null || object === exclude || object.destroyed || object.status.sleeping) {
        return false;
      }

      return accept?.(bbox, object) ?? true;
    };
  }

  #collisionMapper = ({ bbox, pointer: [kind, i] }: RTreePublicNode): t.Collision => {
    return { bbox, object: this.objects.get(kind, i)! };
  };
}
