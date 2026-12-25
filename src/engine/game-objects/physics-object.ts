import { ifAlive, ifDead, ifSleeping } from "#engine/game-objects/decorators";
import { GameObject, type GameObjectOptions } from "#engine/game-objects/game-object";
import { CollisionStatus } from "#engine/game-objects/collision-status";
import { CollisionMode } from "#engine/game-objects/collision-mode";

import { PhysicsObjectMotion } from "#engine/game-objects/physics-object/motion";
import { registerPhysicsStatsState } from "#engine/game-objects/physics-object/stats-state";

import type { Collision, CollisionPredicate, CollisionScore, Game } from "#engine/game";
import type { PoolPointer } from "#engine/game-object-pool";
import type { StateValue } from "#engine/game-objects";
import type { InitPhysicsOptions } from "#engine/game-objects/physics-object/types";

export { PhysicsObjectMotion } from "#engine/game-objects/physics-object/motion";
export { CollisionStatus } from "#engine/game-objects/collision-status";
export type { InitPhysicsOptions, PhysicsMoveResult } from "#engine/game-objects/physics-object/types";

type MoveEffect = (status: CollisionStatus, impactSpeed?: number) => void;

const ridingTolerance: Record<number, number> = {};

export abstract class PhysicsObject<T extends GameObjectOptions = GameObjectOptions> extends GameObject<T> {
  static readonly stats = {
    vx: 0,
    vy: 0,
    gravity: -1800,
    onGround: false,
  };

  readonly motion = new PhysicsObjectMotion(this);

  get stats() {
    return this.#stats;
  }

  override get redrawEvent() {
    return this.canvas.events.main;
  }

  protected get canRestOnSupport() {
    return false;
  }

  #stats = PhysicsObject.stats;
  #riding: GameObject | null = null;
  #lastMoveHadSupport = false;

  // Опора может быть отдельной частью объекта, например крышей лифта
  readonly #ridingBounds: [number, number, number, number] = [0, 0, 0, 0];

  readonly #MAX_RIDING_TOLERANCE = 10;
  readonly #INITIAL_RIDING_TOLERANCE = 5;
  readonly #COLLISION_EPSILON = 0.001;

  constructor() {
    super();
    registerPhysicsStatsState(this);
  }

  override destroy() {
    if (this.destroyed) {
      return;
    }

    this.#riding = null;
    this.motion.reset();

    super.destroy();
  }

  @ifDead
  override create(game: Game, poolPointer: PoolPointer, opts?: T, snapshot?: StateValue): T {
    this.#stats = { ...(this.constructor as typeof PhysicsObject).stats };
    this.motion.reset();
    return super.create(game, poolPointer, opts, snapshot);
  }

  @ifAlive
  @ifSleeping(0)
  override move(dx: number, dy: number, deltaSeconds?: number): number {
    return this.#move(dx, dy, deltaSeconds);
  }

  updateStats(patch: (stats: typeof PhysicsObject.stats) => Partial<typeof PhysicsObject.stats>) {
    Object.assign(this.stats, patch(this.stats));
  }

  teleport(x: number, y: number) {
    this.prevX = this.x = x;
    this.prevY = this.y = y;
    this.#riding = null;
    this.#lastMoveHadSupport = false;
    this.updateStats(() => ({ vx: 0, vy: 0, onGround: false }));
  }

  protected initPhysics({ beforeMove, afterMove }: InitPhysicsOptions = {}) {
    const { stats } = this;
    this.#lastMoveHadSupport = false;

    const result = {
      status: CollisionStatus.NoCollision,
      impactSpeed: undefined as number | undefined,
      ceilingImpactSpeed: 0,
      gainedSupport: false,
      lostSupport: false
    };

    const finishStep: MoveEffect = (moveStatus, impactSpeed) => {
      const hasSupport = (moveStatus & CollisionStatus.BottomCollision) !== 0;
      const hitCeiling = (moveStatus & CollisionStatus.TopCollision) !== 0;
      const ceilingImpactSpeed = hitCeiling ? Math.max(0, stats.vy) : 0;
      stats.onGround = hasSupport;

      if (hitCeiling) {
        stats.vy = 0;

      } else if (stats.onGround) {
        stats.vy = stats.gravity;
      }

      if (afterMove != null) {
        const hadSupport = this.#lastMoveHadSupport;
        this.#lastMoveHadSupport = hasSupport;
        result.status = moveStatus;
        result.impactSpeed = impactSpeed;
        result.ceilingImpactSpeed = ceilingImpactSpeed;
        result.gainedSupport = hasSupport && !hadSupport;
        result.lostSupport = !hasSupport && hadSupport;
        afterMove(result);
      }
    };

    this.render.on(this.redrawEvent, (payload) => {
      beforeMove?.(payload);

      // Гравитация
      stats.vy = Math.max(stats.gravity, stats.vy + stats.gravity * payload.delta);

      if (this.status.sleeping) {
        finishStep(CollisionStatus.NoCollision);
        return;
      }

      this.#move(stats.vx * payload.delta, stats.vy * payload.delta, payload.delta, finishStep);
    });
  }

  protected hasCollision(x = this.x, y = this.y, width = this.width, height = this.height, accept?: CollisionPredicate): boolean {
    return this.world.hasCollision(x, y, x + width, y + height, this, accept);
  }

  protected findBestCollision(
    x: number,
    y: number,
    score: CollisionScore
  ): Collision | null {
    return this.world.findBestCollision(x, y, x + this.width, y + this.height, score, this);
  }

  protected findInteractCollisions(x = this.x, y = this.y): readonly Collision[] {
    return this.world.findInteractCollisions(x, y, x + this.width, y + this.height, this);
  }

  protected findCollisions(
    x = this.x,
    y = this.y,
    width = this.width,
    height = this.height,
    accept?: CollisionPredicate
  ): readonly Collision[] {
    return this.world.findCollisions(x, y, x + width, y + height, this, accept);
  }

  #move(dx: number, dy: number, deltaSeconds?: number, effect?: MoveEffect): number {
    if (this.motion.kinematic) {
      return this.#finishMove(this.kinematicMove(dx, dy), undefined, effect);
    }

    return this.#solidMove(dx, dy, deltaSeconds, effect);
  }

  #finishMove(status: CollisionStatus, impactSpeed?: number, effect?: MoveEffect): number {
    this.onMove(status);
    effect?.(status, impactSpeed);
    return status;
  }

  #solidMove(dx: number, dy: number, deltaSeconds?: number, effect?: MoveEffect): number {
    this.prevX = this.x;
    this.prevY = this.y;

    let impactSpeed = this.#updateRiding(dx, dy, deltaSeconds);
    let moveStatus: CollisionStatus = this.#riding == null ? CollisionStatus.NoCollision : CollisionStatus.BottomCollision;

    if (dy < 0 && moveStatus & CollisionStatus.BottomCollision) {
      dy = 0;
    }

    if (!this.#exitCollision()) {
      return this.#finishMove(CollisionStatus.Crashed, undefined, effect);
    }

    if (dx !== 0) {
      const targetX = this.x + dx;
      const startY = this.y;

      const canStep = dy <= 0 && (this.stats.onGround || Boolean(moveStatus & CollisionStatus.BottomCollision));
      const newX = this.#moveX(dx, canStep);

      if (newX !== this.x) {
        this.x = newX;
      }

      if (this.y > startY) {
        moveStatus |= CollisionStatus.BottomCollision;
        dy = 0;
      }

      if (newX !== targetX) {
        moveStatus |= dx > 0 ? CollisionStatus.RightCollision : CollisionStatus.LeftCollision;
      }
    }

    if (dy !== 0) {
      const targetY = this.y + dy;
      impactSpeed = this.#moveY(dy, deltaSeconds) ?? impactSpeed;

      if (this.y !== targetY) {
        moveStatus |= dy < 0 ? CollisionStatus.BottomCollision : CollisionStatus.TopCollision;
      }
    }

    return this.#finishMove(moveStatus, impactSpeed, effect);
  }

  #updateRiding(dx: number, dy: number, deltaSeconds?: number) {
    // При движении вверх отрываемся от платформы, чтобы она не притягивала объект обратно
    if (dy > 0) {
      this.#riding = null;
      this.render.setVisualOffsetY(0);
      return undefined;
    }

    const lastRiding = this.#riding;
    const bounds = this.#ridingBounds;

    let restPermission: boolean | null = null;

    const canStayAtRest = this.canRestOnSupport && this.stats.onGround && dx === 0;
    const hasLiveSupport = lastRiding != null && !lastRiding.destroyed;

    // При таком зазоре прежняя опора выигрывает поиск за счёт приоритета
    const atSupportHeight = this.y === bounds[3] + this.#COLLISION_EPSILON;

    if (canStayAtRest && hasLiveSupport && atSupportHeight) {
      restPermission = lastRiding.ask.restOn?.(this, bounds) ?? null;

      if (restPermission === true) {
        this.render.setVisualOffsetY(0);
        lastRiding.visit(this, CollisionStatus.BottomCollision);

        if (lastRiding.destroyed) {
          this.#riding = null;
        }

        return undefined;
      }
    }

    const { fps } = this.canvas;

    // Для разных FPS стартовое значение погрешности будет отличаться.
    // Например, при 60 FPS платформа будет двигаться куда большими шагами, нежели при 144 FPS.
    const RIDING_TOLERANCE = ridingTolerance[fps] ?? Math.min(
      this.#INITIAL_RIDING_TOLERANCE * (144 / fps),
      this.#MAX_RIDING_TOLERANCE
    );

    ridingTolerance[fps] = RIDING_TOLERANCE;

    const lastShiftX = lastRiding == null ? 0 : this.#shift(lastRiding.x, lastRiding.prevX);
    const lastShiftY = lastRiding == null ? 0 : this.#shift(lastRiding.y, lastRiding.prevY);

    // Из-за динамической природы платформ и ошибок округления, нужно закладывать некоторую погрешность.
    // В базовом случае берется просто примерное подходящее число, а в дальнейшем учитываем скорость платформы.
    const ridingYTolerance = lastRiding != null ?
      Math.max(1, Math.ceil(Math.abs(lastShiftY))) :
      RIDING_TOLERANCE;

    const ridingXTolerance = lastRiding != null ?
      Math.ceil(Math.abs(lastShiftX)) :
      RIDING_TOLERANCE;

    const predictedTop = bounds[3] + lastShiftY;

    // Выбираем поверхность у ног, сохраняя прежнюю опору при близких результатах
    const collision = this.findBestCollision(this.x, this.y - ridingYTolerance, (bbox, object) => {
      const top = bbox[3];
      const distance = Math.abs(this.y - top);
      const overlap = Math.min(this.x + this.width, bbox[2]) - Math.max(this.x, bbox[0]);

      if (this.y < top && object.ask.collisionMode?.(this) === CollisionMode.OneWayTop) {
        return Infinity;
      }

      // Неподвижная поверхность не может подхватить объект снизу из-за погрешности поиска
      if (object.x === object.prevX && object.y === object.prevY && this.y < top - 1) {
        return Infinity;
      }

      if (distance > ridingYTolerance || overlap <= ridingXTolerance) {
        return Infinity;
      }

      const sameSurface = object === lastRiding && Math.abs(top - predictedTop) <= 1;

      // Небольшой приоритет прежней опоры, чтобы не переключаться между близкими поверхностями
      return distance - (sameSurface ? 0.25 : 0);
    });

    const riding = collision?.object ?? (restPermission === false ? null : lastRiding);

    let shiftX = 0;
    let shiftY = 0;

    if (riding != null) {
      if (riding === lastRiding) {
        shiftX = lastShiftX;
        shiftY = lastShiftY;

      } else {
        shiftX = this.#shift(riding.x, riding.prevX);
        shiftY = this.#shift(riding.y, riding.prevY);
      }
    }

    const left = collision?.bbox[0] ?? bounds[0] + shiftX;
    const right = collision?.bbox[2] ?? bounds[2] + shiftX;
    const top = collision?.bbox[3] ?? bounds[3] + shiftY;

    // Проверяем, что мы все еще стоим на платформе
    const distanceToPlatform = riding == null ? Infinity : this.y - top;
    const isStandingOnPlatform = riding == null || riding.destroyed ?
      false :
      Math.abs(distanceToPlatform) <= ridingYTolerance &&
      this.x + this.width - left > ridingXTolerance &&
      right - this.x > ridingXTolerance;

    if (riding != null && isStandingOnPlatform) {
      const { x, y } = this;
      this.#riding = riding;
      bounds[0] = left;
      bounds[1] = collision?.bbox[1] ?? bounds[1] + shiftY;
      bounds[2] = right;
      bounds[3] = top;

      // Корректирую позицию объекта под позицию платформы на которой он стоит
      this.x += shiftX;

      // Ставим объект чуть-чуть выше, чтобы не провоцировать расчеты коллизий
      this.y = top + this.#COLLISION_EPSILON;

      // Из‑за потери точности при работе с дробными числами иногда возникает
      // эффект "парения в воздухе" при движении на быстрой платформе.
      // Это значение используется для визуальной фиксации спрайта, но не вызывает коллизий.
      this.render.setVisualOffsetY(shiftY);

      const impactSpeed = !this.stats.onGround && this.stats.vy < 0 ?
        this.#impactSpeed(riding, deltaSeconds) :
        undefined;

      riding.visit(this, CollisionStatus.BottomCollision, impactSpeed);

      if (!riding.destroyed) {
        return impactSpeed;
      }

      this.x = x;
      this.y = y;
    }

    this.#riding = null;
    this.render.setVisualOffsetY(0);

    return undefined;
  }

  #exitCollision(): boolean {
    if (!this.hasCollision(this.x, this.y)) {
      return true;
    }

    const collisions = this.#findSolidCollisions(this.x, this.y, this.width, this.height);

    if (collisions.length === 0) {
      return true;
    }

    // Собираем все границы препятствий
    let nearestX = null;
    let nearestY = null;
    let minDistance = Infinity;

    for (const { bbox: [minX, minY, maxX, maxY] } of collisions) {
      // Вычисляем расстояния до каждой стороны
      const distToLeft = Math.abs(this.x - maxX);
      const distToRight = Math.abs((this.x + this.width) - minX);
      const distToTop = Math.abs(this.y - maxY);
      const distToBottom = Math.abs((this.y + this.height) - minY);

      // Находим ближайшую сторону
      const minDist = Math.min(distToLeft, distToRight, distToTop, distToBottom);

      if (minDist < minDistance) {
        minDistance = minDist;

        if (minDist === distToLeft) {
          nearestX = maxX;
          nearestY = this.y;

        } else if (minDist === distToRight) {
          nearestX = minX - this.width;
          nearestY = this.y;

        } else if (minDist === distToTop) {
          nearestX = this.x;
          nearestY = maxY;

        } else if (minDist === distToBottom) {
          nearestX = this.x;
          nearestY = minY - this.height;
        }
      }
    }

    if (nearestX != null || nearestY != null) {
      const x = nearestX ?? this.x;
      const y = nearestY ?? this.y;

      if (!this.hasCollision(x, y, this.width, this.height, this.#isSolidCollision)) {
        this.x = x;
        this.y = y;
        return true;
      }
    }

    return false;
  }

  #moveX(delta: number, canStep: boolean): number {
    const target = this.x + delta;

    const left = Math.min(this.x, target);
    const right = Math.max(this.x, target) + this.width;

    if (!this.hasCollision(left, this.y, right - left, this.height)) {
      return target;
    }

    const collisions = this.#findSolidCollisions(left, this.y, right - left, this.height);

    let resolved = target;

    for (const { bbox } of collisions) {
      resolved = delta > 0 ?
        Math.min(resolved, bbox[0] - this.width) :
        Math.max(resolved, bbox[2]);
    }

    if (resolved !== target && canStep && this.#stepUp(left, right, resolved, delta > 0, collisions)) {
      return target;
    }

    if (resolved !== target) {
      for (const { bbox, object } of collisions) {
        const edge = delta > 0 ? bbox[0] - this.width : bbox[2];

        if (edge === resolved) {
          object.visit(this, delta > 0 ? CollisionStatus.RightCollision : CollisionStatus.LeftCollision, Math.abs(this.stats.vx));
        }
      }
    }

    return resolved;
  }

  #stepUp(left: number, right: number, stopX: number, movingRight: boolean, collisions: readonly Collision[]): boolean {
    let surfaceY = this.y;
    let support: GameObject | null = null;

    for (const { bbox, object } of collisions) {
      const edge = movingRight ? bbox[0] - this.width : bbox[2];

      if (edge !== stopX) {
        continue;
      }

      const height = bbox[3] - this.y;

      if (height <= 0 || !Number.isFinite(height) || object.ask.stepUp?.(this, height) !== true) {
        return false;
      }

      if (bbox[3] > surfaceY) {
        surfaceY = bbox[3];
        support = object;
      }
    }

    if (support == null) {
      return false;
    }

    const { x, y, width, height } = this;

    const raisedY = surfaceY + this.#COLLISION_EPSILON;
    const verticalSweepHeight = height + (raisedY - y);

    const blockedAbove = this.hasCollision(x, y, width, verticalSweepHeight, this.#isSolidCollision);

    if (blockedAbove) {
      return false;
    }

    const blockedAhead = this.hasCollision(left, raisedY, right - left, height, this.#isSolidCollision);

    if (blockedAhead) {
      return false;
    }

    this.y = raisedY;
    support.visit(this, CollisionStatus.BottomCollision);
    return true;
  }

  #moveY(delta: number, deltaSeconds?: number): number | undefined {
    const target = this.y + delta;

    const bottom = Math.min(this.y, target);
    const top = Math.max(this.y, target) + this.height;

    if (!this.hasCollision(this.x, bottom, this.width, top - bottom)) {
      this.y = target;
      return undefined;
    }

    const upward = delta > 0;

    const collisions = this.findCollisions(this.x, bottom, this.width, top - bottom, (bbox, object) =>
      (!upward && this.y >= bbox[3]) || this.#isSolidCollision(bbox, object));

    const status = upward ? CollisionStatus.TopCollision : CollisionStatus.BottomCollision;
    const edge = upward ? 1 : 3;

    const offset = upward ? this.height : 0;
    const nearest = upward ? Math.min : Math.max;

    while (true) {
      let resolved = target;

      for (const { bbox, object } of collisions) {
        if (!object.destroyed) {
          resolved = nearest(resolved, bbox[edge] - offset);
        }
      }

      if (resolved === target) {
        this.y = target;
        return undefined;
      }

      let landingImpactSpeed: number | undefined;

      for (const { bbox, object } of collisions) {
        if (object.destroyed || bbox[edge] - offset !== resolved) {
          continue;
        }

        let impactSpeed: number | undefined;

        if (upward) {
          impactSpeed = Math.abs(this.stats.vy);

        } else if (!this.stats.onGround) {
          impactSpeed = this.#impactSpeed(object, deltaSeconds);
        }

        object.visit(this, status, impactSpeed);

        if (!upward && !object.destroyed && impactSpeed != null) {
          landingImpactSpeed = Math.max(landingImpactSpeed ?? 0, impactSpeed);
        }
      }

      // Если удар разрушил препятствие, проверяем оставшуюся часть пути
      if (collisions.some(({ bbox, object }) => !object.destroyed && bbox[edge] - offset === resolved)) {
        this.y = resolved;
        return landingImpactSpeed;
      }
    }
  }

  #findSolidCollisions(x: number, y: number, width: number, height: number) {
    return this.findCollisions(x, y, width, height, this.#isSolidCollision);
  }

  readonly #isSolidCollision: CollisionPredicate = (_bbox, object) =>
    object.ask.collisionMode?.(this) !== CollisionMode.OneWayTop;

  #impactSpeed(surface: GameObject, deltaSeconds?: number) {
    let surfaceSpeed = 0;

    if (deltaSeconds != null && deltaSeconds > 0) {
      surfaceSpeed = (surface.y - surface.prevY) / deltaSeconds;
    }

    return Math.max(0, surfaceSpeed - this.stats.vy);
  }

  #shift(current: number, previous: number): number {
    return current === previous ? 0 : current - previous;
  }
}
