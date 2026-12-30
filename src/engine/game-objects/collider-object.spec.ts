import { describe, expect, it, vi } from "vitest";

import { AnimationDefinition } from "#lib/animation-definition";
import { EventEmitter, handler } from "#lib/event-emitter";

import { LoadedAnimation } from "#engine/animation";
import { World, type Game } from "#engine/game";
import { ColliderObject, CollisionBody, CollisionStatus, InteractObject } from "#engine/game-objects";
import { registerVisitor } from "#engine/game-objects/visitors";

import type { PoolPointer } from "#engine/game-object-pool";

function createGame() {
  const world = new World({ persistentObjects: [] });
  const events = {
    scene: handler({ withFlush: true }),
    interact: handler({ withFlush: true })
  };

  const emitter = new EventEmitter(events);

  const game = {
    world,
    canvas: { events, emitter, delta: 0.5, fps: 60, canvas: { height: 600 } },
    sleep: { register() {} }
  } as unknown as Game;

  return { game, world, events };
}

function createAnimation(collisionY: number) {
  return new LoadedAnimation({} as ImageBitmap, new AnimationDefinition({
    params: { collisionBounds: { x: 0, y: collisionY, width: 100, height: 50 } },
    sprites: [{ x: 0, y: 0, width: 100, height: 100, duration: 100, spriteId: "" }]
  }));
}

function getObject<T extends ColliderObject>(world: World, pointer: PoolPointer, ctor: new () => T): T {
  const object = world.objects.get(...pointer);

  if (!(object instanceof ctor)) {
    throw new Error(`Expected ${ctor.name} in the object pool`);
  }

  return object;
}

describe("ColliderObject collision", () => {
  it("runs animation visitors before object visitors even when the object list starts empty", () => {
    const { game, world } = createGame();
    const animationVisit = vi.fn();
    const objectVisit = vi.fn();
    registerVisitor("testSurface", () => animationVisit);
    const show = new LoadedAnimation({} as ImageBitmap, AnimationDefinition.fromRaw({
      params: { visitors: { testSurface: {} } },
      sprites: [{ x: 0, y: 0, width: 100, height: 20, duration: 100, spriteId: "" }]
    }));

    const pointer = world.objects.add(ColliderObject, game, { show, visitors: [] });
    const owner = getObject(world, pointer, ColliderObject);
    const actor = new ColliderObject();
    owner.visit(actor);
    expect(animationVisit).toHaveBeenCalledOnce();

    animationVisit.mockClear();
    owner.options.visitors = [objectVisit];
    owner.visit(actor, CollisionStatus.BottomCollision, 240);
    expect(animationVisit).toHaveBeenCalledExactlyOnceWith(owner, actor, CollisionStatus.BottomCollision, 240);
    expect(objectVisit).toHaveBeenCalledExactlyOnceWith(owner, actor, CollisionStatus.BottomCollision, 240);
    expect(animationVisit).toHaveBeenCalledBefore(objectVisit);
  });

  it("reuses a stationary support until the solid surface changes", () => {
    class RestingObject extends InteractObject {
      protected override get canRestOnSupport() {
        return true;
      }

      override init() {
        super.init();
        this.initPhysics();
      }
    }

    const { game, world, events } = createGame();
    const supportPointer = world.objects.add(ColliderObject, game, { bbox: [0, 0, 100, 50] });
    const support = getObject(world, supportPointer, ColliderObject);
    const pointer = world.objects.add(RestingObject, game, { bbox: [10, 50, 30, 70] });
    const rider = getObject(world, pointer, RestingObject);
    const find = vi.spyOn(world, "findBestCollision");
    const visit = vi.spyOn(support, "visit");
    const frame = (now: number) => events.interact.emit({ now, delta: 1 / 60 });

    frame(16);
    frame(32);
    expect(find).toHaveBeenCalledTimes(1);
    expect(visit).toHaveBeenCalledTimes(2);
    expect(rider.stats.onGround).toBe(true);

    support.collision.toInteract();
    frame(48);
    expect(find).toHaveBeenCalledTimes(2);
    expect(rider.stats.onGround).toBe(false);
    expect(rider.y).toBeLessThan(50);
  });

  it("moves its geometry between solid and interaction trees", () => {
    const { game, world } = createGame();
    const pointer = world.objects.add(ColliderObject, game, { bbox: [0, 0, 100, 20] });
    const object = getObject(world, pointer, ColliderObject);

    expect(world.statics.search(-1, -1, 101, 21)).toHaveLength(1);

    object.collision.toInteract();
    expect(object.collision.kind).toBe(CollisionBody.Kind.Interact);
    expect(world.statics.search(-1, -1, 101, 21)).toHaveLength(0);
    expect(world.staticInteracts.search(-1, -1, 101, 21)).toHaveLength(1);

    object.collision.toSolid();
    expect(world.staticInteracts.search(-1, -1, 101, 21)).toHaveLength(0);
    expect(world.statics.search(-1, -1, 101, 21)).toHaveLength(1);

    object.destroy();
  });

  it("teleports static shapes immediately without activating dynamic updates", () => {
    const { game, world, events } = createGame();
    const pointer = world.objects.add(ColliderObject, game, { bbox: [0, 0, 100, 20] });
    const object = getObject(world, pointer, ColliderObject);
    const flush = vi.spyOn(object.collision, "flush");
    object.collision.addShape(() => [object.x, object.top, object.right, object.top + 10]);

    object.teleport(200, 50);
    expect(world.statics.search(-1, -1, 101, 31)).toEqual([]);
    expect(world.statics.search(210, 55, 220, 60)[0]?.bbox).toEqual([200, 50, 300, 70]);
    expect(world.statics.search(210, 72, 220, 78)[0]?.bbox).toEqual([200, 70, 300, 80]);

    object.collision.moved();
    events.scene.emit(undefined);
    expect(flush).not.toHaveBeenCalled();
    expect(world.statics.search(199, 49, 301, 81)).toHaveLength(2);
  });

  it("rebuilds a teleported dynamic collider at its new position on the next flush", () => {
    const { game, world, events } = createGame();
    const pointer = world.objects.add(ColliderObject, game, { bbox: [0, 0, 100, 20] });
    const object = getObject(world, pointer, ColliderObject);
    object.move(10, 0);
    events.scene.emit(undefined);
    expect(world.dynamics.search(10, 0, 110, 20)).toHaveLength(1);

    object.teleport(200, 50);
    world.dynamics.clear();
    events.scene.emit(undefined);
    expect(world.statics.search(0, 0, 310, 80)).toEqual([]);
    expect(world.dynamics.search(0, 0, 310, 80)).toEqual([{ pointer, bbox: [200, 50, 300, 70] }]);
  });

  it("updates retained static geometry while the collider sleeps", () => {
    const { game, world } = createGame();
    const first = createAnimation(0);
    const second = createAnimation(25);
    const pointer = world.objects.add(ColliderObject, game, { show: first, x: 10, y: 20 });
    const object = getObject(world, pointer, ColliderObject);

    object.status.sleep();
    object.animation.play(second);
    object.collision.toInteract();
    expect(world.statics.search(0, 0, 200, 200)).toEqual([]);
    expect(world.staticInteracts.search(0, 0, 200, 200)[0]?.bbox).toEqual([10, 45, 110, 95]);

    object.destroy();
    expect(world.staticInteracts.search(0, 0, 200, 200)).toEqual([]);
  });

  it("flushes only awake dynamic colliders and resets the subscription on reuse", () => {
    const { game, world, events } = createGame();
    const options = { bbox: [0, 0, 100, 20] as const };
    const pointer = world.objects.add(ColliderObject, game, options);
    const object = getObject(world, pointer, ColliderObject);
    const flush = vi.spyOn(object.collision, "flush");
    const frame = () => {
      world.dynamics.clear();
      events.scene.emit(undefined);
    };

    frame();
    expect(flush).not.toHaveBeenCalled();

    object.x = 10;
    object.collision.moved();
    frame();
    expect(flush).toHaveBeenCalledTimes(1);
    expect(world.dynamics.search(0, 0, 120, 30)).toHaveLength(1);

    object.status.sleep();
    frame();
    expect(flush).toHaveBeenCalledTimes(1);
    expect(world.dynamics.search(0, 0, 120, 30)).toHaveLength(0);

    object.status.wake();
    frame();
    frame();
    expect(flush).toHaveBeenCalledTimes(3);
    expect(world.statics.search(0, 0, 120, 30)).toHaveLength(1);

    frame();
    expect(flush).toHaveBeenCalledTimes(3);

    object.x = 20;
    object.collision.moved();
    object.destroy();
    expect(events.scene.flush!.size).toBe(0);

    const reused = world.objects.add(ColliderObject, game, options);
    expect(world.objects.get(...reused)).toBe(object);
    frame();
    expect(flush).toHaveBeenCalledTimes(3);
    object.destroy();
  });

  it("restores the default kind when a pooled object is created again", () => {
    const { game, world } = createGame();
    const pointer = world.objects.add(InteractObject, game, { bbox: [0, 0, 100, 20] });
    const object = getObject(world, pointer, InteractObject);

    expect(object.collision.kind).toBe(CollisionBody.Kind.Interact);

    object.collision.toSolid();
    object.destroy();
    expect(() => object.collision.toInteract()).toThrow(/destroyed object/);

    const reused = world.objects.add(InteractObject, game, { bbox: [0, 0, 100, 20] });

    expect(world.objects.get(...reused)).toBe(object);
    expect(object.collision.kind).toBe(CollisionBody.Kind.Interact);
    expect(world.statics.search(-1, -1, 101, 21)).toHaveLength(0);
    expect(world.staticInteracts.search(-1, -1, 101, 21)).toHaveLength(1);

    object.destroy();
  });

  it("requires geometry before registering a static collision", () => {
    const { game, world } = createGame();

    expect(() => world.objects.add(ColliderObject, game, {})).toThrow(/needs width and height/);
    expect(world.statics.search(-100, -100, 100, 100)).toEqual([]);
  });

  it("keeps an explicit bbox without a sprite", () => {
    const { game, world } = createGame();
    const pointer = world.objects.add(ColliderObject, game, { bbox: [0, 0, 100, 20] });
    const object = world.objects.get(...pointer)!;

    expect(world.statics.search(-1, -1, 101, 21)[0]?.bbox).toEqual([0, 0, 100, 20]);
    object.destroy();
  });

  it("keeps the finite edges of an unbounded collider", () => {
    const { game, world } = createGame();
    world.objects.add(ColliderObject, game, { bbox: [-Infinity, -Infinity, 120, 300] });
    expect(world.statics.search(0, 0, 1, 1)[0]?.bbox).toEqual([-Infinity, -Infinity, 120, 300]);
  });

  it("preserves zero coordinates when a collider moves to the origin", () => {
    const { game, world } = createGame();
    const pointer = world.objects.add(ColliderObject, game, { bbox: [-20, -40, -10, -20] });
    const platform = getObject(world, pointer, ColliderObject);
    platform.move(10, 20);
    platform.collision.flush(0);
    expect(world.dynamics.search(-5, -5, 5, 5)[0]?.bbox).toEqual([-10, -20, 0, 0]);
  });

  it("applies scaled sprite insets to single and patterned colliders", () => {
    const { game, world } = createGame();
    const show = new LoadedAnimation({} as ImageBitmap, new AnimationDefinition({
      params: { maxHeight: 40, collisionBounds: { x: 10, y: 40, width: 180, height: 50 } },
      sprites: [{ x: 0, y: 0, width: 200, height: 100, duration: 100, spriteId: "" }]
    }));

    const pointer = world.objects.add(ColliderObject, game, { show, x: 100, y: 200 });
    const object = getObject(world, pointer, ColliderObject);
    expect(world.statics.search(0, 0, 300, 300)[0]?.bbox).toEqual([104, 204, 176, 224]);

    object.move(10, 0);
    object.collision.flush(0);
    expect(world.dynamics.search(0, 0, 300, 300)[0]?.bbox).toEqual([114, 204, 186, 224]);

    world.objects.add(ColliderObject, game, { show, bbox: [100, 200, 300, 240] });
    expect(world.statics.search(0, 0, 400, 300)[0]?.bbox).toEqual([104, 204, 296, 224]);
  });

  it("updates only when an animation changes the collision rectangle", () => {
    const { game, world } = createGame();
    const first = createAnimation(0);
    const second = createAnimation(25);

    const insert = vi.spyOn(world.statics, "insert");
    const remove = vi.spyOn(world.statics, "remove");

    const pointer = world.objects.add(ColliderObject, game, { show: first, x: 10, y: 20 });
    const object = getObject(world, pointer, ColliderObject);
    object.animation.play(first);

    expect(insert).toHaveBeenCalledTimes(1);
    expect(remove).not.toHaveBeenCalled();

    object.animation.play(second);

    expect(insert).toHaveBeenCalledTimes(2);
    expect(remove).toHaveBeenCalledTimes(1);
    expect(world.statics.search(0, 0, 200, 200)[0]?.bbox).toEqual([10, 45, 110, 95]);

    object.animation.stop();
    expect(world.statics.search(0, 0, 200, 200)[0]?.bbox).toEqual([10, 20, 110, 120]);

    object.destroy();
  });
});
