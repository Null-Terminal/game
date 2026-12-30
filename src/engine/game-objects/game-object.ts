import { cache } from "#utils/decorators/cache";

import { EventEmitter, handler } from "#lib/event-emitter";

import { AnimationPlayback, LoadedAnimation } from "#engine/animation";
import { CollisionStatus } from "#engine/game-objects/collision-status";

import { ifAlive, ifDead, ifSleeping } from "#engine/game-objects/decorators";
import { KindedObject } from "#engine/game-objects/kinded-object";

import { GameObjectState, type StateValue } from "#engine/game-objects/game-object/state";
import { GameObjectStatus } from "#engine/game-objects/game-object/status";

import { GameObjectDebug } from "#engine/game-objects/game-object/debug";
import { GameObjectSound } from "#engine/game-objects/game-object/sound";
import { GameObjectRender, type BitmapRenderPayload } from "#engine/game-objects/game-object/render/servant";
import { Movement } from "#engine/game-objects/game-object/movement";
import { runVisitors } from "#engine/game-objects/visitors";
import { attachAnimationHooks } from "#engine/animation/hooks/registry";

import { registerPositionState } from "#engine/game-objects/game-object/state/position";

import type { Game, WorldObject } from "#engine/game";
import type { Arena } from "#engine/game/arena";
import type { World } from "#engine/game/world";
import type { PoolPointer } from "#engine/game-object-pool";
import type { BBoxTuple } from "#engine/rtree";
import type * as go from "#engine/game-objects/game-object/types";

export type * from "#engine/game-objects/game-object/types";

export { GameObjectDebug } from "#engine/game-objects/game-object/debug";
export { GameObjectRender } from "#engine/game-objects/game-object/render/servant";
export { GameObjectSound } from "#engine/game-objects/game-object/sound";

export type { DebugBounds, DebugPart } from "#engine/game-objects/game-object/debug";

export abstract class GameObject<T extends go.GameObjectOptions = go.GameObjectOptions> extends KindedObject {
  static readonly with: go.WithMap = {};
  static readonly animations: go.Animations = {};

  @cache
  static get animationEntries() {
    const entries = Object.entries(this.animations);

    entries.forEach(([name, value]) => {
      if (value instanceof LoadedAnimation) {
        value.name = name;
      }
    });

    return entries;
  }

  static refs<O extends go.GameObjectOptions>() {
    return <const E extends go.WithMap<O>>(entries: E & { [I in keyof E]: go.RefOf<O, E[I]> }): E => entries;
  }

  readonly refs: go.Refs<(typeof GameObject)["with"]> = {};

  acceptor: GameObject | null = null;
  readonly animations = GameObject.animations;
  readonly animation: EventEmitter<go.AnimationEvents<this["animations"]>> = new EventEmitter({
    ...(this.constructor as typeof GameObject).animationEntries.reduce((map, [name]) => {
      map[name] = handler<string>();
      return map;
    }, {} as any /* WTF TS? */)
  });

  game!: Game;
  poolPointer!: PoolPointer;

  world!: World;
  arena: Arena | null = null;

  options!: T;
  effects!: go.Effects & Required<Pick<go.Effects, "speed" | "scale">>;

  bbox: BBoxTuple | null = null;

  x = 0;
  prevX = 0;

  y = 0;
  prevY = 0;

  readonly state: GameObjectState = new GameObjectState(this);
  readonly status = new GameObjectStatus(this);

  @cache
  get render(): GameObjectRender {
    return new GameObjectRender(this);
  }

  @cache
  get movement(): Movement {
    return this.#movement = new Movement(this);
  }

  @cache
  get sound(): GameObjectSound {
    return this.#sound = new GameObjectSound(this);
  }

  @cache
  get debug(): GameObjectDebug {
    return new GameObjectDebug(this);
  }

  get name(): string {
    return this.constructor.name;
  }

  get ask(): Readonly<Partial<go.GameObjectQuestions>> {
    return this.#ask;
  }

  get canvas() {
    return this.game.canvas;
  }

  get redrawEvent() {
    return this.game.canvas.events.main;
  }

  get sleepable() {
    return true;
  }

  get sleepBounds(): BBoxTuple | null {
    // Пользовательские проверки, например параллакс, используют свои координаты
    if (this.isFarFromViewport !== GameObject.prototype.isFarFromViewport) {
      return null;
    }

    const bounds: BBoxTuple = [this.left, this.bottom, this.right, this.top];
    return bounds.every(Number.isFinite) ? bounds : null;
  }

  get nowPlaying(): go.PlayableAnimation | null {
    return this.render.nowPlaying;
  }

  get width() {
    return this.#width;
  }

  get height() {
    return this.#height;
  }

  get left(): number {
    return this.x;
  }

  get right(): number {
    // При бесконечном начале оси только bbox сохраняет противоположную границу
    return this.x === -Infinity ? this.bbox?.[2] ?? Infinity : this.x + this.width;
  }

  get bottom(): number {
    return this.y;
  }

  get top(): number {
    return this.y === -Infinity ? this.bbox?.[3] ?? Infinity : this.y + this.height;
  }

  protected set width(value: number) {
    this.#width = value;
  }

  protected set height(value: number) {
    this.#height = value;
  }

  #width = 0;
  #height = 0;

  #sound: GameObjectSound | null = null;
  #movement: Movement | null = null;
  readonly #ask: Partial<go.GameObjectQuestions> = {};

  // Конструктор не инициализирует экземпляр объекта, для этого нужно вызвать create
  constructor() {
    super(true);
    registerPositionState(this);
  }

  abstract init(): void;

  override destroy() {
    if (this.destroyed) {
      return;
    }

    try {
      super.destroy();

    } finally {
      try {
        this.#sound?.reset();
        this.#movement?.reset();
        this.render.clear();
        this.animation.off();
        this.status.reset();

      } finally {
        this.arena?.releaseObject(this);
        this.arena = null;
        this.world.objects.release(this);
      }
    }
  }

  reindex(index: number) {
    if (this.status.sleeping) {
      this.game.sleep.reindex(this, index);
    }

    this.poolPointer = [this.poolPointer[0], index];
  }

  @ifDead
  create(game: Game, poolPointer: PoolPointer, opts?: T, snapshot?: StateValue): T {
    this.revive();
    this.status.reset();

    this.game = game;
    this.poolPointer = poolPointer;

    const resolvedOptions = { ...opts! } as T;
    this.options = resolvedOptions;

    try {
      this.#initializeState(resolvedOptions);
      this.#createRefs();
      this.init();

      const animation = typeof resolvedOptions.show === "string" ?
        this.animations[resolvedOptions.show] :
        resolvedOptions.show;

      if (animation != null) {
        this.play(animation);
      }

      if (resolvedOptions.movement != null) {
        this.movement.follow(resolvedOptions.movement);
      }

      if (snapshot !== undefined) {
        this.state.restore(snapshot);
      }

      game.sleep.register(this);
      this.mountFlush();

      return resolvedOptions;

    } catch (err) {
      this.destroy();
      throw err;
    }
  }

  @ifAlive
  visit(actor: GameObject, status?: CollisionStatus, impactSpeed?: number) {
    const visitors = this.options.visitors ?? this.getVisitAnimation(actor)?.visitors;

    if (visitors != null) {
      runVisitors(visitors, this, actor, status, impactSpeed);
    }

    this.onVisit(actor, status, impactSpeed);
  }

  @ifAlive
  @ifSleeping(0)
  move(dx: number, dy: number): number {
    const status = this.kinematicMove(dx, dy);
    this.onMove(status);
    return status;
  }

  @ifAlive
  ensurePlaying(animation: go.PlayableAnimation) {
    if (this.nowPlaying !== animation) {
      this.play(animation);
    }
  }

  @ifAlive
  play(animation: go.PlayableAnimation) {
    this.render.stopRedraw();

    let playback: go.AnimationInstance;
    let onBitmapCulled: ((elapsed: number) => void) | undefined;

    let detachHooks: Destructor | undefined;
    let stopHooks: LoadedAnimation["hooks"]["stop"] | undefined;

    if (typeof animation === "function") {
      playback = animation(this);

    } else {
      const bitmapPlayback = this.#createBitmapPlayback(animation);
      playback = bitmapPlayback;
      onBitmapCulled = bitmapPlayback.onCulled;
      detachHooks = attachAnimationHooks(animation.hooks.play, this);
      stopHooks = animation.hooks.stop;
    }

    const defaultSound = playback.sounds?.default;

    if (defaultSound != null) {
      this.sound.play(defaultSound);
    }

    this.render.onRedraw((frame) => {
      playback.draw(frame);

      if (this.debug.enabled) {
        this.debug.draw(frame);
      }

      playback.advance?.(frame.elapsed);
    }, animation, {
      onBitmapCulled,

      onStop: () => {
        try {
          detachHooks?.();

        } finally {
          if (defaultSound != null) {
            this.#sound?.stop(defaultSound);
          }

          playback.destroy?.();
        }

        if (stopHooks != null) {
          for (const hook of stopHooks) {
            hook(this);
          }
        }
      }
    });
  }

  teleport(x: number, y: number) {
    this.prevX = this.x = x;
    this.prevY = this.y = y;
  }

  isFarFromViewport(distanceScreens: number): boolean {
    if (
      !Number.isFinite(this.x) ||
      !Number.isFinite(this.y) ||
      !Number.isFinite(this.width) ||
      !Number.isFinite(this.height)
    ) {
      return false;
    }

    const { camera, canvas } = this.game;
    const { width, height } = canvas;

    const gapX = Math.max(camera.x - (this.x + this.width), this.x - (camera.x + width), 0);
    const gapY = Math.max(camera.y - (this.y + this.height), this.y - (camera.y + height), 0);

    return gapX > distanceScreens * width || gapY > distanceScreens * height;
  }

  protected bindFlush() {}

  protected mountFlush() {
    // Подписка на flush нужна только объектам со своей реализацией bindFlush
    if (this.bindFlush === GameObject.prototype.bindFlush) {
      return;
    }

    const { flush } = this.redrawEvent;

    if (flush == null) {
      return;
    }

    this.render.on(flush, () => {
      if (this.destroyed || this.status.sleeping) {
        return;
      }

      this.bindFlush();
    });
  }

  protected kinematicMove(dx: number, dy: number): CollisionStatus {
    this.prevX = this.x;
    this.prevY = this.y;

    this.x = this.x + dx;
    this.y = this.y + dy;

    // У подклассов коды могут отличаться
    return CollisionStatus.NoCollision;
  }

  protected registerAsk(handlers: Partial<go.GameObjectQuestions>) {
    Object.assign(this.#ask, handlers);
  }

  protected onVisit(_actor: GameObject, _status?: CollisionStatus, _impactSpeed?: number) {}

  protected getVisitAnimation(_actor: GameObject): LoadedAnimation | null {
    const animation = this.nowPlaying;
    return animation instanceof LoadedAnimation ? animation : null;
  }

  protected createRefOptions(childOpts?: go.WithEntry[1]): go.DefaultGameObjectOptions & {
    x: number;
    y: number;
    bbox?: BBoxTuple;
  } {
    const opts = { ...this.options, x: 0, y: 0, ...childOpts, acceptor: this };

    if (childOpts?.key == null) {
      delete opts.key;
    }

    return opts;
  }

  protected onMove(_status: number) {
    // Ничего не делает по умолчанию
  }

  #initializeState(opts: T) {
    this.x = 0;
    this.y = 0;

    this.width = 0;
    this.height = 0;
    this.bbox = null;

    if ("bbox" in opts && opts.bbox != null) {
      const [minX, minY, maxX, maxY] = opts.bbox;
      this.bbox = opts.bbox;

      this.x = minX;
      this.y = minY;

      this.width = Number.isFinite(minX) && Number.isFinite(maxX) ? maxX - minX : Infinity;
      this.height = Number.isFinite(minY) && Number.isFinite(maxY) ? maxY - minY : Infinity;

    } else {
      if ("x" in opts) {
        this.x = opts.x ?? 0;
      }

      if ("y" in opts) {
        this.y = opts.y ?? 0;
      }
    }

    this.prevX = this.x;
    this.prevY = this.y;
    this.effects = { scale: 1, speed: 1, ...opts.effects };
    this.acceptor = opts.acceptor ?? null;
  }

  #createBitmapPlayback(animation: LoadedAnimation): go.AnimationInstance & { onCulled(elapsed: number): void } {
    const playback = new AnimationPlayback(animation);
    const { bbox, effects } = this;

    const frameHooks = animation.hooks.frames;

    let enteredFrame = true;

    // Для объекта без bbox фиксируем ширину и высоту по самому широкому спрайту
    if (bbox == null) {
      this.width = animation.maxWidth * effects.scale;
      this.height = animation.maxHeight * effects.scale;
    }

    const emitFrame = () => {
      if (playback.shouldEmitEvent) {
        this.animation.events[animation.name]?.emit(playback.sprite.spriteId);
      }

      const shouldRunFrameHooks = enteredFrame && frameHooks != null;

      if (shouldRunFrameHooks && this.nowPlaying === animation) {
        enteredFrame = false;

        const hooks = frameHooks.get(playback.sprite.spriteId);

        if (hooks != null) {
          for (const hook of hooks) {
            hook(this);
          }
        }
      }
    };

    const advance = (elapsed: number) => {
      enteredFrame = playback.advance(elapsed);
    };

    return {
      sounds: animation.sounds,

      draw: (frame) => {
        const bitmapFrame = frame as BitmapRenderPayload;

        bitmapFrame.frameIndex = playback.frameIndex;
        bitmapFrame.animation = animation;

        this.render.drawBitmap(bitmapFrame);
        emitFrame();
      },

      advance,

      onCulled: (elapsed) => {
        emitFrame();
        advance(elapsed);
      }
    };
  }

  #createRefs() {
    const withMap = (this.constructor as typeof GameObject).with as go.WithMap<T>;

    for (const [name, entry] of Object.entries(withMap)) {
      const child = typeof entry === "function" ? entry(this.options) : entry;

      if (child == null) {
        continue;
      }

      const [go, childOptions] = child;
      const resolvedOptions = this.createRefOptions(childOptions);

      if (childOptions != null) {
        // Бесконечный край не сдвигает детей: -Infinity + x остаётся -Infinity
        const originX = Number.isFinite(this.x) ? this.x : 0;
        const originY = Number.isFinite(this.y) ? this.y : 0;

        if ("bbox" in childOptions && childOptions.bbox != null) {
          const { bbox } = childOptions;
          resolvedOptions.bbox = [bbox[0] + originX, bbox[1] + originY, bbox[2] + originX, bbox[3] + originY];

        } else {
          // Коробка родителя не наследуется: bbox ребёнка задаёт только его запись
          delete resolvedOptions.bbox;
          resolvedOptions.x = (resolvedOptions.x ?? 0) + originX;
          resolvedOptions.y = (resolvedOptions.y ?? 0) + originY;
        }
      }

      this.#createRef(name, go, resolvedOptions, "with");
    }

    if (this.options.accept != null) {
      const acceptMap = this.options.accept as go.WithMap<T>;

      for (const [name, entry] of Object.entries(acceptMap)) {
        const child = typeof entry === "function" ? entry(this.options) : entry;

        if (child == null) {
          continue;
        }

        const [go, childOptions] = child;
        this.#createRef(name, go, { ...childOptions, acceptor: this }, "accept");
      }
    }
  }

  #createRef(name: string, go: WorldObject[0], opts: WorldObject[1], group: "with" | "accept") {
    const pointer = this.arena != null ?
      this.arena.createChildObject(`${group}:${name}`, go, opts) :
      this.world.createPersistentObject(go, opts);

    if (pointer == null) {
      this.refs[name] = null;
      return;
    }

    const instance = this.world.objects.get(...pointer)!;
    this.refs[name] = instance;

    this.onDestroy(() => {
      instance.destroy();

      instance.acceptor = null;
      this.refs[name] = null;
    });
  }
}
