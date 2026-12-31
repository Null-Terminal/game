import { isPositive } from "#utils/validators";

import { Destroyable } from "#lib/destroyable";

import type { Subscription } from "#lib/event-emitter";

import { Arena } from "#engine/game/arena/arena";

import type { ArenasSettings, World } from "#engine/game";
import type { GameObject } from "#engine/game-objects";

import type { ArenaEntry, ArenaGroup, PendingCommit, PreparedTransition } from "#engine/game/arena/arenas/types";
import type * as t from "#engine/game/arena/types";

export class Arenas<T extends Record<string, t.ArenaSource> = Record<string, t.ArenaSource>>
  extends Destroyable implements Iterable<Arena> {

  static declare<const T extends Record<string, t.ArenaSource>>(
    sources: T,
    opts?: t.ArenasOptions
  ): t.ArenasDeclaration<T> {
    const refs = Object.fromEntries(Object.entries(sources).map(([name, source]) => [
      name,
      Arena.ref(source, name)
    ])) as t.ArenaRefs<T>;

    const refsToPreload = new Set<t.ArenaRef>();

    if (opts?.unload != null) {
      const { checkInterval } = opts.unload;

      if (checkInterval != null && !isPositive(checkInterval)) {
        throw new RangeError(`${this.name}.declare: expected positive interval`);
      }
    }

    return {
      refs,

      preload(...selected) {
        for (const ref of selected) {
          refsToPreload.add(ref);
        }

        return this;
      },

      create(world) {
        return new Arenas(world, refs, refsToPreload, opts);
      }
    };
  }

  readonly refs: t.ArenaRefs<T>;
  readonly options: t.ResolvedArenasOptions;
  readonly world: World;

  get size() {
    let count = 0;

    for (const _arena of this) {
      count++;
    }

    return count;
  }

  readonly #refsToPreload: Set<t.ArenaRef>;
  readonly #entriesByRef = new Map<t.ArenaRef, ArenaEntry>();
  readonly #entriesByArena = new Map<Arena, ArenaEntry>();

  readonly #suspendedGroupByArena = new Map<Arena, ArenaGroup>();
  #activeGroup: ArenaGroup = { arenas: new Set() };

  readonly #transitioning = new WeakSet<AbortSignal>();
  #cameraOverride: { arena: Arena; handle: Disposable } | null = null;

  readonly #settingsSubscription: Subscription;
  #settings: ArenasSettings | null;

  readonly #readyToUnload = new Set<Arena>();
  readonly #scheduledUnloads = new Set<Arena>();
  #lastAutoUnloadCheckAt = performance.now();

  readonly #pendingCommits: PendingCommit[] = [];
  #fallbackFrame = 0;

  protected constructor(
    world: World,
    refs: t.ArenaRefs<T>,
    refsToPreload: Set<t.ArenaRef>,
    opts?: t.ArenasOptions
  ) {
    super();
    this.refs = refs;

    this.options = {
      unload: { checkInterval: opts?.unload?.checkInterval ?? 1000 }
    };

    this.world = world;
    this.#refsToPreload = new Set(refsToPreload);

    this.#settings = world.game.settings.get("arenas");

    this.#settingsSubscription = world.game.settings.events.change.on((key) => {
      if (key === "arenas") {
        this.#settings = world.game.settings.get("arenas");
      }
    });

    this.onDestroy(this.#cleanup);
  }

  *[Symbol.iterator](): IterableIterator<Arena> {
    for (const arena of this.#entriesByArena.keys()) {
      if (arena.loaded) {
        yield arena;
      }
    }
  }

  getByRef(ref: t.ArenaRef): Arena | undefined {
    return this.#entriesByRef.get(ref)?.arena;
  }

  async preload(): Promise<void> {
    for (const ref of this.#refsToPreload) {
      await this.loadArena(ref);
    }
  }

  async loadArena(
    input: t.ArenaRef | t.ArenaSource,
    snapshot?: t.ArenaSnapshot
  ): Promise<Arena> {
    const group = this.#activeGroup;

    const ref = typeof input === "function" ? undefined : input;
    const source = typeof input === "function" ? input : input.source;

    const entry = ref == null ? {} : this.#getOrCreateEntry(ref);

    if (entry.loadPromise != null) {
      return entry.loadPromise;
    }

    entry.loadPromise = this.#loadEntry(entry, source, group, snapshot);

    try {
      return await entry.loadPromise;

    } finally {
      delete entry.loadPromise;
      this.#removeEmptyEntry(entry);
    }
  }

  unloadArena(arena: Arena): Promise<void> {
    return this.#commitEntry(this.#requireEntryForArena(arena), () => {
      this.#removeArenaFromGroups(arena);
      this.#unloadArena(arena);
    });
  }

  restoreArena(arena: Arena): Promise<Arena> {
    const entry = this.#requireEntryForArena(arena);

    if (!arena.unloaded) {
      throw new Error(`${this.constructor.name}.restoreArena: arena is not unloaded`);
    }

    return this.#commitEntry(entry, () => {
      arena.restore();

      this.#activeGroup.arenas.add(arena);
      this.updateAutoUnload(arena);

      return arena;
    });
  }

  destroyArena(arena: Arena): Promise<void> {
    const entry = this.#requireEntryForArena(arena);

    return this.#commitEntry(entry, () => {
      this.#entriesByArena.delete(arena);
      this.#readyToUnload.delete(arena);

      this.#removeArenaFromGroups(arena);
      this.#suspendedGroupByArena.delete(arena);

      if (entry.arena === arena) {
        delete entry.arena;
      }

      arena.destroy();
    });
  }

  async transition(
    sourceArena: Arena,
    destinationRef: t.ArenaRef,
    actor: GameObject,
    opts: string | t.ArenaTransitionOptions = {}
  ): Promise<boolean> {
    const sourceEntry = this.#requireEntryForArena(sourceArena);

    const { arrivalName = "default", beforeLeave, signal } = typeof opts === "string" ?
      { arrivalName: opts } :
      opts;

    const actorSignal = actor.abortSignal;

    const canLeave = () =>
      sourceArena.loaded &&
      !signal?.aborted &&
      !actorSignal.aborted &&
      actor.world === this.world &&
      actor.arena !== sourceArena;

    if (actor.destroyed || !canLeave() || this.#transitioning.has(actorSignal)) {
      return false;
    }

    this.#transitioning.add(actorSignal);

    const wasSuspended = actor.status.suspended;

    let destinationEntry: ArenaEntry | undefined;

    try {
      if (!wasSuspended) {
        actor.status.suspend();

        if (!canLeave()) {
          return false;
        }
      }

      if (beforeLeave) {
        const completed = await beforeLeave({ arena: sourceArena, actor });

        if (completed === false || !canLeave()) {
          return false;
        }
      }

      await this.#waitForDestination(destinationRef);

      if (!canLeave()) {
        return false;
      }

      destinationEntry = this.#getOrCreateEntry(destinationRef);

      const destination = destinationEntry.arena;
      const definition = await this.#prepareDefinition(destinationEntry, destinationRef.source);

      if (!canLeave()) {
        return false;
      }

      const { arrivals } = definition;

      const arrival = arrivals != null && Object.hasOwn(arrivals, arrivalName) ?
        arrivals[arrivalName] :
        undefined;

      if (arrival == null) {
        throw new Error(`Arena "${destinationRef.name ?? "unnamed"}" has no arrival point "${arrivalName}"`);
      }

      const transition = {
        source: sourceArena,
        actor,
        entry: destinationEntry,
        definition,
        arrival
      };

      const arrived = await this.#commitEntry(sourceEntry, () => {
        if (!canLeave() || destination?.destroyed) {
          return null;
        }

        return this.#commitTransition(transition);
      });

      if (!arrived?.loaded || actorSignal.aborted) {
        return false;
      }

      await arrival.afterEnter?.({ arena: arrived, actor });

      return true;

    } finally {
      this.#transitioning.delete(actorSignal);

      if (destinationEntry != null) {
        this.#removeEmptyEntry(destinationEntry);
      }

      // Не снимаем чужую паузу, в том числе после повторной выдачи объекта из пула
      if (!wasSuspended && !actorSignal.aborted) {
        actor.status.resume();
      }
    }
  }

  updateAutoUnload(arena: Arena) {
    if (arena.loaded && this.#entriesByArena.has(arena) && arena.allAsleep) {
      this.#readyToUnload.add(arena);

    } else {
      this.#readyToUnload.delete(arena);
    }
  }

  checkAutoUnload(now: number) {
    if (!this.#autoUnloadEnabled() || this.#readyToUnload.size === 0) {
      return;
    }

    if (now - this.#lastAutoUnloadCheckAt < this.options.unload.checkInterval) {
      return;
    }

    this.#lastAutoUnloadCheckAt = now;

    const { sleep } = this.world.game;

    for (const arena of this.#readyToUnload) {
      if (!arena.autoUnload || this.#scheduledUnloads.has(arena)) {
        continue;
      }

      this.#scheduledUnloads.add(arena);

      void this.#commitEntry(this.#requireEntryForArena(arena), () => {
        sleep.wakeNearby();

        const readyToUnload =
          arena.loaded &&
          arena.autoUnload &&
          arena.allAsleep;

        if (readyToUnload && !sleep.hasPendingWake(arena) && this.#autoUnloadEnabled()) {
          this.#removeArenaFromGroups(arena);
          this.#unloadArena(arena);
        }
      })
        .catch((err) => console.error(`${this.constructor.name}: automatic unload failed`, err))
        .finally(() => this.#scheduledUnloads.delete(arena));
    }
  }

  flush() {
    if (this.#pendingCommits.length === 0) {
      return;
    }

    const pending = this.#pendingCommits.splice(0);

    for (const commit of pending) {
      commit.run();
    }
  }

  #getOrCreateEntry(ref: t.ArenaRef): ArenaEntry {
    let entry = this.#entriesByRef.get(ref);

    if (entry == null) {
      entry = { ref };
      this.#entriesByRef.set(ref, entry);
    }

    return entry;
  }

  #requireEntryForArena(arena: Arena): ArenaEntry {
    const entry = this.#entriesByArena.get(arena);

    if (entry == null) {
      throw new Error(`${this.constructor.name}: arena does not belong to this world`);
    }

    return entry;
  }

  #removeEmptyEntry(entry: ArenaEntry) {
    const { ref, arena, loadPromise, definitionPromise, commitPromise } = entry;

    if (
      ref != null &&
      arena == null &&
      loadPromise == null &&
      definitionPromise == null &&
      commitPromise == null &&
      this.#entriesByRef.get(ref) === entry
    ) {
      this.#entriesByRef.delete(ref);
    }
  }

  async #loadEntry(
    entry: ArenaEntry,
    source: t.ArenaSource,
    group: ArenaGroup,
    snapshot?: t.ArenaSnapshot
  ): Promise<Arena> {
    const { commitPromise } = entry;

    if (commitPromise != null) {
      await Promise.allSettled([commitPromise]);
    }

    const { arena } = entry;

    if (arena?.loaded) {
      group.arenas.add(arena);
      return arena;
    }

    if (arena?.unloaded) {
      return this.#commitEntry(entry, () => {
        this.#restoreOrSuspend(arena, group);
        return arena;
      });
    }

    const definition = await this.#prepareDefinition(entry, source);

    return this.#commit(() => {
      const current = entry.arena;

      if (current != null) {
        this.#restoreOrSuspend(current, group);
        return current;
      }

      return this.#createArena(entry, definition, snapshot, group);
    });
  }

  async #prepareDefinition(entry: ArenaEntry, source: t.ArenaSource): Promise<t.ArenaDefinition> {
    if (entry.arena != null) {
      return entry.arena.definition;
    }

    entry.definitionPromise ??= this.#readDefinition(source).catch((error: unknown) => {
      delete entry.definitionPromise;
      throw error;
    });

    return entry.definitionPromise;
  }

  async #readDefinition(source: t.ArenaSource): Promise<t.ArenaDefinition> {
    const { world } = this;

    if (world.destroyed) {
      throw new Error(`${this.constructor.name}.loadArena: world is not active`);
    }

    const definition = await source(world.abortSignal);

    if (world.destroyed) {
      throw new Error(`${this.constructor.name}.loadArena: world was destroyed during loading`);
    }

    return definition;
  }

  #createArena(
    entry: ArenaEntry,
    definition: t.ArenaDefinition,
    snapshot?: t.ArenaSnapshot,
    group?: ArenaGroup
  ): Arena {
    const arena = new Arena(this.world, definition, snapshot);
    delete entry.definitionPromise;

    try {
      if (group == null || group === this.#activeGroup) {
        arena.restore();
      }

    } catch (err) {
      try {
        arena.destroy();

      } catch (cause) {
        throw new AggregateError([err, cause], `${this.constructor.name}.loadArena: rollback failed`, { cause });
      }

      throw err;
    }

    entry.arena = arena;
    this.#entriesByArena.set(arena, entry);
    group?.arenas.add(arena);
    this.updateAutoUnload(arena);

    return arena;
  }

  #restoreOrSuspend(arena: Arena, group: ArenaGroup) {
    if (arena.unloaded && group === this.#activeGroup) {
      arena.restore();
      this.updateAutoUnload(arena);
    }

    group.arenas.add(arena);
  }

  async #waitForDestination(ref: t.ArenaRef) {
    let entry = this.#entriesByRef.get(ref);

    while (entry != null) {
      if (entry.loadPromise != null) {
        await entry.loadPromise;

      } else if (entry.commitPromise != null) {
        await Promise.allSettled([entry.commitPromise]);

      } else {
        return;
      }

      // Уничтожение арены может удалить запись, поэтому снова ищем её по ссылке
      entry = this.#entriesByRef.get(ref);
    }
  }

  #commitTransition({ source, actor, entry, definition, arrival }: PreparedTransition): Arena {
    const { camera, sleep } = this.world.game;

    const group = entry.arena == null ?
      undefined :
      this.#suspendedGroupByArena.get(entry.arena);

    const destination = this.#restoreArrivalArenas(
      entry,
      definition,
      group,
      camera.target === actor
    );

    this.#unloadOnArrival(
      source,
      destination,
      actor.arena,
      definition.keepLoadedOnArrival,
      group
    );

    const { spawn, cameraFocus } = arrival;

    actor.teleport(spawn.x - actor.width / 2, spawn.y);

    if (camera.target === actor) {
      camera.focus(cameraFocus?.x ?? spawn.x, cameraFocus?.y ?? spawn.y + actor.height);

      if (definition.music === null) {
        this.world.game.audio.music.stop();

      } else if (definition.music !== undefined) {
        this.world.game.audio.music.play(definition.music);
      }
    }

    sleep.wakeNearby();

    return destination;
  }

  #restoreArrivalArenas(
    entry: ArenaEntry,
    definition: t.ArenaDefinition,
    group: ArenaGroup | undefined,
    followsActor: boolean
  ): Arena {
    let target = entry.arena;

    const activated: Arena[] = [];

    try {
      if (target == null) {
        target = this.#createArena(entry, definition);
        activated.push(target);
      }

      // Подписки отрисовки создаются заново, поэтому порядок арен должен совпадать с исходным
      for (const arena of this.#entriesByArena.keys()) {
        if ((arena === target || group?.arenas.has(arena)) && arena.unloaded) {
          arena.restore();
          activated.push(arena);
          this.updateAutoUnload(arena);
        }
      }

      if (followsActor) {
        this.#applyCamera(target);
      }

    } catch (err) {
      for (const arena of activated.reverse()) {
        this.#unloadArena(arena);
      }

      throw err;
    }

    return target;
  }

  #unloadOnArrival(
    source: Arena,
    destination: Arena,
    actorArena: Arena | null,
    keepLoaded: readonly t.ArenaRef[] | undefined,
    destinationGroup: ArenaGroup | undefined
  ) {
    const previousGroup = this.#activeGroup;

    if (source === destination) {
      return;
    }

    if (keepLoaded == null && destinationGroup == null) {
      previousGroup.arenas.add(destination);
      previousGroup.arenas.delete(source);
      this.#unloadArena(source);
      return;
    }

    const nextGroup = destinationGroup ?? { arenas: new Set<Arena>() };
    nextGroup.arenas.add(destination);

    if (actorArena != null) {
      nextGroup.arenas.add(actorArena);
    }

    for (const ref of keepLoaded ?? []) {
      const arena = this.getByRef(ref);

      if (arena?.loaded) {
        nextGroup.arenas.add(arena);
      }
    }

    for (const arena of previousGroup.arenas) {
      if (!nextGroup.arenas.has(arena)) {
        this.#unloadArena(arena);
      }
    }

    this.#suspendedGroupByArena.set(source, previousGroup);
    this.#suspendedGroupByArena.delete(destination);

    this.#activeGroup = nextGroup;
  }

  #removeArenaFromGroups(arena: Arena) {
    if (this.#cameraOverride?.arena === arena) {
      this.#resetCamera();
    }

    this.#activeGroup.arenas.delete(arena);

    for (const group of this.#suspendedGroupByArena.values()) {
      group.arenas.delete(arena);
    }
  }

  #applyCamera(arena: Arena) {
    const { camera } = this.world.game;

    const previous = this.#cameraOverride?.arena;

    this.#resetCamera();

    try {
      if (arena.definition.camera != null) {
        this.#cameraOverride = { arena, handle: camera.override(arena.definition.camera) };
      }

    } catch (err) {
      if (previous?.definition.camera != null) {
        this.#cameraOverride = { arena: previous, handle: camera.override(previous.definition.camera) };
      }

      throw err;
    }
  }

  #resetCamera() {
    this.#cameraOverride?.handle[Symbol.dispose]();
    this.#cameraOverride = null;
  }

  #autoUnloadEnabled() {
    return this.#settings?.autoUnload === true && this.world.game.settings.get("sleep") != null;
  }

  #unloadArena(arena: Arena) {
    if (!arena.loaded) {
      return;
    }

    this.#readyToUnload.delete(arena);
    arena.unload();
  }

  #commitEntry<T>(entry: ArenaEntry, action: () => T): Promise<T> {
    const result = this.#commit(action);
    entry.commitPromise = result;

    void Promise.allSettled([result]).then(() => {
      if (entry.commitPromise === result) {
        delete entry.commitPromise;
        this.#removeEmptyEntry(entry);
      }
    });

    return result;
  }

  #commit<T>(action: () => T): Promise<T> {
    const { world } = this;

    const runAction = () => {
      if (world.destroyed) {
        throw new Error(`${this.constructor.name}: world is destroyed`);
      }

      return action();
    };

    if (world.destroyed) {
      return Promise.reject(new Error(`${this.constructor.name}: world is destroyed`));
    }

    const { canvas } = world;

    if (canvas.paused || !canvas.running) {
      return Promise.resolve().then(runAction);
    }

    const deferred = Promise.withResolvers<T>();

    this.#pendingCommits.push({
      run: () => {
        const result = new Promise<T>((resolve) => {
          resolve(runAction());
        });

        void result.then(deferred.resolve, deferred.reject);
      },

      reject: deferred.reject
    });

    if (this.#fallbackFrame === 0) {
      this.#fallbackFrame = requestAnimationFrame(() => {
        this.#fallbackFrame = 0;

        if (canvas.paused || !canvas.running) {
          this.flush();
        }
      });
    }

    return deferred.promise;
  }

  readonly #cleanup = () => {
    this.#resetCamera();
    this.#settingsSubscription.dispose();

    cancelAnimationFrame(this.#fallbackFrame);

    const error = new Error(`${this.constructor.name}: world was destroyed`);

    for (const commit of this.#pendingCommits.splice(0)) {
      commit.reject(error);
    }

    const errors: unknown[] = [];

    for (const arena of this.#entriesByArena.keys()) {
      try {
        arena.destroy();

      } catch (err) {
        errors.push(err);
      }
    }

    this.#entriesByRef.clear();
    this.#entriesByArena.clear();

    this.#suspendedGroupByArena.clear();
    this.#activeGroup.arenas.clear();

    this.#readyToUnload.clear();
    this.#scheduledUnloads.clear();

    if (errors.length === 1) {
      throw errors[0];
    }

    if (errors.length > 1) {
      throw new AggregateError(errors, `${this.constructor.name}.destroy: arenas failed to unload`);
    }
  };
}
