import { isPositive } from "#utils/validators";

import { Destroyable } from "#lib/destroyable";

import { RTree } from "#engine/rtree";

import type { Game, SleepSettings } from "#engine/game";
import type { Arena } from "#engine/game/arena";
import type { World } from "#engine/game/world";

import type { GameObject } from "#engine/game-objects";
import type { BBoxTuple, RTreeEntry, RTreePublicNode } from "#engine/rtree";
import type { GameSleepOptions } from "#engine/game/sleep/types";

export class GameSleep extends Destroyable {
  readonly game: Game;
  readonly options: Required<GameSleepOptions>;

  #settings: SleepSettings | null;

  readonly #awakeObjects = new Set<GameObject>();
  readonly #unindexedSleepers = new Set<GameObject>();

  #wakeWorld: World | null = null;

  readonly #sleepIndexes = new Map<World, RTree>();
  readonly #sleepEntries = new WeakMap<GameObject, RTreeEntry>();

  // Кандидаты на пробуждение в следующих кадрах
  readonly #wakeQueue: (GameObject | null)[] = [];

  // Арены, которые кандидаты в очереди могут удерживать от выгрузки
  readonly #arenasWithWakeCandidates = new Set<Arena>();

  // Защита от вложенного поиска при пробуждении объектов
  #waking = false;

  // Результат поиска спящих объектов устарел, нужно заново собрать кандидатов
  #wakeDirty = true;

  #lastSleepCheckAt: number | null = null;
  #lastWakeCheckAt: number | null = null;

  #cameraX = 0;
  #cameraY = 0;

  #width = 0;
  #height = 0;

  constructor(game: Game) {
    super();
    this.game = game;

    const {
      sleepCheckInterval = 1000,
      wakeCheckInterval = 250,
      wakeDistanceFactor = 0.8,
      immediateWakeDistanceScreens = 0.5,
      wakeBatchSize = 32
    } = game.options.sleep ?? {};

    if (!isPositive(wakeDistanceFactor) || wakeDistanceFactor >= 1) {
      throw new RangeError(`${this.constructor.name}: expected a wake factor between 0 and 1`);
    }

    if (!isPositive(sleepCheckInterval) || !isPositive(wakeCheckInterval)) {
      throw new RangeError(`${this.constructor.name}: expected positive sleep and wake intervals`);
    }

    if (!Number.isFinite(immediateWakeDistanceScreens) || immediateWakeDistanceScreens < 0) {
      throw new RangeError(`${this.constructor.name}: invalid immediate wake distance`);
    }

    if (!Number.isSafeInteger(wakeBatchSize) || wakeBatchSize <= 0) {
      throw new RangeError(`${this.constructor.name}: expected a positive integer wake batch size`);
    }

    this.options = {
      sleepCheckInterval,
      wakeCheckInterval,
      wakeDistanceFactor,
      immediateWakeDistanceScreens,
      wakeBatchSize
    };

    this.#settings = game.settings.get("sleep");

    this.onDestroy(game.settings.events.change.on((key) => {
      if (key !== "sleep") {
        return;
      }

      this.#settings = game.settings.get("sleep");
      this.#lastSleepCheckAt = null;
      this.#lastWakeCheckAt = null;
      this.#wakeDirty = true;
      this.#clearWakeQueue();

      if (this.#settings == null) {
        this.#wakeAll();
      }
    }));
  }

  register(go: GameObject) {
    if (!go.sleepable || go.options.sleep === false) {
      return;
    }

    const subscription = go.status.events.sleepChange.on((sleeping) => {
      if (sleeping) {
        this.#addSleeping(go);

      } else {
        this.#removeSleeping(go);
        this.#awakeObjects.add(go);
      }
    });

    go.onDestroy(() => {
      subscription.dispose();

      const queuedAt = this.#wakeQueue.indexOf(go);

      if (queuedAt !== -1) {
        this.#wakeQueue[queuedAt] = null;
      }

      if (!this.#awakeObjects.delete(go)) {
        this.#removeSleeping(go);
      }
    });

    if (go.status.sleeping) {
      this.#addSleeping(go);

    } else {
      this.#awakeObjects.add(go);
      const distanceScreens = this.#settings?.distanceScreens;

      if (distanceScreens != null) {
        this.#sleepIfFar(go, distanceScreens);
      }
    }
  }

  reindex(go: GameObject, nextIndex: number) {
    const sleepEntry = this.#sleepEntries.get(go);

    if (sleepEntry == null) {
      return;
    }

    this.#sleepIndexes.get(go.world)?.reindex(...sleepEntry, nextIndex);
    sleepEntry[1] = nextIndex;

    this.#wakeDirty = true;
  }

  tick(now: number) {
    if (this.#settings == null) {
      return;
    }

    const { sleepCheckInterval, wakeCheckInterval, wakeBatchSize } = this.options;

    let wokeNearby = 0;

    if (this.#lastWakeCheckAt == null || now - this.#lastWakeCheckAt >= wakeCheckInterval) {
      this.#lastWakeCheckAt = now;
      wokeNearby = this.wakeNearby();
    }

    this.#drainWakeQueue(wakeBatchSize - wokeNearby);

    const settings = this.#settings;

    if (settings == null) {
      return;
    }

    const lastSleepCheckAt = this.#lastSleepCheckAt;
    const shouldCheckSleep = lastSleepCheckAt == null || now - lastSleepCheckAt >= sleepCheckInterval;

    if (shouldCheckSleep) {
      this.#lastSleepCheckAt = now;
      this.#sleepFarObjects(settings.distanceScreens);
    }
  }

  sync() {
    if (this.#settings != null) {
      this.wakeNearby();
      this.#drainWakeQueue(Infinity);

      if (this.#settings != null) {
        this.#sleepFarObjects(this.#settings.distanceScreens);
      }
    }
  }

  wakeNearby() {
    if (this.#waking || this.#settings == null || !this.game.hasWorld) {
      return 0;
    }

    const { camera, canvas, world } = this.game;
    const { x, y, target } = camera;
    const { width, height } = canvas;

    let wokeNearby = 0;

    if (target?.status.sleeping) {
      target.status.wake();
      wokeNearby++;
    }

    const settings = this.#settings;

    if (settings == null) {
      return wokeNearby;
    }

    const sameCameraPosition = x === this.#cameraX && y === this.#cameraY;
    const sameCanvasSize = width === this.#width && height === this.#height;

    if (!this.#wakeDirty && world === this.#wakeWorld && sameCameraPosition && sameCanvasSize) {
      return wokeNearby;
    }

    this.#cameraX = x;
    this.#cameraY = y;

    this.#width = width;
    this.#height = height;

    this.#wakeDirty = false;
    this.#wakeWorld = world;

    this.#clearWakeQueue();

    const { wakeDistanceFactor, immediateWakeDistanceScreens } = this.options;

    const distance = settings.distanceScreens * wakeDistanceFactor;
    const immediateDistance = Math.min(distance, immediateWakeDistanceScreens);

    const marginX = width * distance;
    const marginY = height * distance;

    const nearby = this.#sleepIndexes.get(world)?.search(
      Math.fround(x - marginX),
      Math.fround(y - marginY),
      Math.fround(x + width + marginX),
      Math.fround(y + height + marginY)
    );

    this.#waking = true;

    try {
      for (const go of this.#nearbyObjects(world, nearby, distance)) {
        if (!go.isFarFromViewport(immediateDistance)) {
          go.status.wake();
          wokeNearby++;

        } else if (this.#settings != null) {
          this.#wakeQueue.push(go);

          if (go.arena != null && go.options.keepArenaLoaded !== false) {
            this.#arenasWithWakeCandidates.add(go.arena);
          }
        }
      }

      if (this.#wakeQueue.length > 1) {
        this.#wakeQueue.sort(this.#compareWakeDistance);
      }

    } finally {
      this.#waking = false;
    }

    return wokeNearby;
  }

  hasPendingWake(arena: Arena) {
    if (!this.#arenasWithWakeCandidates.has(arena)) {
      return false;
    }

    for (const go of this.#wakeQueue) {
      if (go?.arena === arena && go.status.sleeping && go.options.keepArenaLoaded !== false) {
        return true;
      }
    }

    return false;
  }

  readonly #compareWakeDistance = (a: GameObject | null, b: GameObject | null) => {
    return this.#getDistanceToViewport(a) - this.#getDistanceToViewport(b);
  };

  *#nearbyObjects(
    world: World,
    nearby: readonly RTreePublicNode[] | undefined,
    distance: number
  ): IterableIterator<GameObject> {
    if (nearby != null) {
      for (const { pointer } of nearby) {
        const go = world.objects.get(...pointer);

        if (go?.status.sleeping && !go.isFarFromViewport(distance)) {
          yield go;
        }
      }
    }

    for (const go of this.#unindexedSleepers) {
      if (go.world === world && !go.isFarFromViewport(distance)) {
        yield go;
      }
    }
  }

  #drainWakeQueue(limit: number) {
    const queue = this.#wakeQueue;

    if (limit <= 0 || queue.length === 0 || this.#settings == null || !this.game.hasWorld) {
      return;
    }

    const { world } = this.game;

    if (world !== this.#wakeWorld) {
      this.#clearWakeQueue();
      return;
    }

    const distance = this.#settings.distanceScreens * this.options.wakeDistanceFactor;

    while (limit > 0 && queue.length > 0) {
      const go = queue.shift();

      if (go?.status.sleeping && !go.destroyed && !go.isFarFromViewport(distance)) {
        go.status.wake();
        limit--;
      }
    }

    if (queue.length === 0) {
      this.#clearWakeQueue();
    }
  }

  #clearWakeQueue() {
    this.#wakeQueue.length = 0;
    this.#arenasWithWakeCandidates.clear();
  }

  #getDistanceToViewport(go: GameObject | null): number {
    const sleepEntry = go == null ? undefined : this.#sleepEntries.get(go);

    if (sleepEntry == null) {
      return Number.MAX_VALUE;
    }

    const [, , left, bottom, right, top] = sleepEntry;

    const gapX = Math.max(this.#cameraX - right, left - (this.#cameraX + this.#width), 0);
    const gapY = Math.max(this.#cameraY - top, bottom - (this.#cameraY + this.#height), 0);

    return Math.max(gapX / Math.max(1, this.#width), gapY / Math.max(1, this.#height));
  }

  #wakeAll() {
    for (const [world, index] of this.#sleepIndexes) {
      const sleeping = index
        .search(-Infinity, -Infinity, Infinity, Infinity)
        .map(({ pointer }) => world.objects.get(...pointer));

      for (const go of sleeping) {
        go?.status.wake();
      }
    }

    for (const go of this.#unindexedSleepers) {
      go.status.wake();
    }
  }

  #sleepFarObjects(distanceScreens: number) {
    for (const go of this.#awakeObjects) {
      this.#sleepIfFar(go, distanceScreens);
    }
  }

  #sleepIfFar(go: GameObject, distanceScreens: number) {
    if (go === this.game.camera.target || !go.sleepable || go.options.sleep === false) {
      return;
    }

    if (go.isFarFromViewport(distanceScreens)) {
      go.status.sleep();
    }
  }

  #addSleeping(go: GameObject) {
    this.#awakeObjects.delete(go);
    this.#wakeDirty = true;

    const bounds = this.#getIndexableBounds(go);

    if (bounds == null) {
      this.#unindexedSleepers.add(go);
      return;
    }

    const { world } = go;
    let index = this.#sleepIndexes.get(world);

    if (index == null) {
      index = new RTree();
      this.#sleepIndexes.set(world, index);
      world.onDestroy(() => this.#sleepIndexes.delete(world));
    }

    const sleepEntry: RTreeEntry = [...go.poolPointer, ...bounds];
    index.insert(...sleepEntry);
    this.#sleepEntries.set(go, sleepEntry);
  }

  #removeSleeping(go: GameObject) {
    if (go.destroyed) {
      this.#wakeDirty = true;
    }

    const sleepEntry = this.#sleepEntries.get(go);

    if (sleepEntry == null) {
      this.#unindexedSleepers.delete(go);
      return;
    }

    this.#sleepEntries.delete(go);
    this.#sleepIndexes.get(go.world)?.remove(...sleepEntry);
  }

  #getIndexableBounds(go: GameObject): BBoxTuple | null {
    const bounds = go.sleepBounds;

    if (bounds == null) {
      return null;
    }

    const left = Math.fround(bounds[0]);
    const bottom = Math.fround(bounds[1]);
    const right = Math.fround(bounds[2]);
    const top = Math.fround(bounds[3]);

    const finite =
      Number.isFinite(left) &&
      Number.isFinite(bottom) &&
      Number.isFinite(right) &&
      Number.isFinite(top);

    const empty =
      left === 0 &&
      bottom === 0 &&
      right === 0 &&
      top === 0;

    return finite && !empty ? [left, bottom, right, top] : null;
  }
}
