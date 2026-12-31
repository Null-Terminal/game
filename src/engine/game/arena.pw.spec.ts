import { expect, test, type JSHandle, type Page } from "@playwright/test";

import type { ArenaDefinition } from "#engine/game";
import type * as fixture from "#engine/game/tests/arena-fixture";

test("a mounted world exposes its game and canvas and rejects a second mount", async ({ page }) => {
  const scene = await createScene(page);
  const result = await scene.evaluate(async ({ game, World, destroy }) => {
    try {
      const world = await game.loadLevel(async () => new World({ persistentObjects: [] }));
      const { game: owner, canvas } = world;
      const error = await world.mount(game).catch((err: Error) => err.message);
      return { sameGame: owner === game, sameCanvas: canvas === game.canvas, error };
    } finally {
      destroy();
    }
  });

  expect(result).toEqual({ sameGame: true, sameCanvas: true, error: "World.mount: already mounted" });
});

test("enterArena teleports a plain game object without leaving a movement delta", async ({ page }) => {
  const scene = await createScene(page);
  const result = await scene.evaluate(async ({ game, World, Arenas, enterArena, ChildProbe, GlobalProbe, destroy }) => {
    const arenas = Arenas.declare({
      outside: () => ({ objects: World.of([[ChildProbe, {}]]) }),
      room: () => ({ objects: [], arrivals: { default: { spawn: { x: 50, y: 30 } } } })
    });

    arenas.preload(arenas.refs.outside);

    try {
      const world = await game.loadLevel(async () => new World({
        arenas, persistentObjects: World.of([[GlobalProbe, { bbox: [0, 0, 20, 10] }]])
      }));

      const owner = world.objects.get(ChildProbe.kind, 0)!;
      const actor = world.objects.get(GlobalProbe.kind, 0)!;
      await enterArena(arenas.refs.room)(owner, actor);
      return [actor.x, actor.y, actor.prevX, actor.prevY, actor.status.suspended];
    } finally {
      destroy();
    }
  });

  expect(result).toEqual([40, 30, 40, 30, false]);
});

test("arena camera options apply on arrival and are released with the world", async ({ page }) => {
  const scene = await createScene(page);
  const result = await scene.evaluate(async ({ game, Arenas, World, CameraProbe, destroy }) => {
    const arenas = Arenas.declare({
      outside: () => ({ objects: [] }),
      room: () => ({
        objects: [],
        camera: { bounds: { bottom: 200, top: 400 } },
        arrivals: { default: { spawn: { x: 50, y: 0 } } }
      }),
      invalid: () => ({
        objects: [],
        camera: { bounds: { bottom: 1, top: -1 } },
        arrivals: { default: { spawn: { x: 90, y: 10 } } }
      })
    });

    arenas.preload(arenas.refs.outside, arenas.refs.room);
    try {
      const world = await game.loadLevel(async () => new World({
        arenas, persistentObjects: World.of([[CameraProbe, {}]])
      }));

      const actor = world.objects.get(CameraProbe.kind, 0)! as InstanceType<typeof CameraProbe>;
      const outside = world.arenas.getByRef(arenas.refs.outside)!;
      const preloaded = game.camera.options.bounds;
      await outside.transitionTo(arenas.refs.room, actor, { beforeLeave: () => false });
      const cancelled = game.camera.options.bounds;
      await outside.transitionTo(arenas.refs.room, actor);
      const arrived = [game.camera.options.bounds, game.camera.y];
      const room = world.arenas.getByRef(arenas.refs.room)!;
      const rejected = await room.transitionTo(arenas.refs.invalid, actor).catch((err) => err instanceof RangeError);
      const preserved = room.loaded && actor.x === 50 && game.camera.options.bounds.bottom === 200;
      await game.loadLevel(async () => new World({ persistentObjects: [] }));
      return { preloaded, cancelled, arrived, rejected, preserved, released: game.camera.options.bounds };
    } finally {
      destroy();
    }
  });

  expect(result).toEqual({
    preloaded: {}, cancelled: {}, arrived: [{ bottom: 200, top: 400 }, 180],
    rejected: true, preserved: true, released: {}
  });
});

test("a transition can cancel before loading and waits for arrival after teleporting", async ({ page }) => {
  const scene = await createScene(page);

  const result = await scene.evaluate(async ({ game, Arenas, World, CameraProbe, destroy }) => {
    const events: string[] = [];
    const arrived = Promise.withResolvers<void>();
    const release = Promise.withResolvers<void>();
    const arenas = Arenas.declare({
      outside: () => ({ objects: [] }),
      inside: (): ArenaDefinition => {
        events.push("load");
        return {
          objects: [],
          arrivals: {
            default: {
              spawn: { x: 15, y: 30 },
              async afterEnter({ actor, arena }) {
                events.push(`arrive:${actor.y}:${arena.loaded}`);
                arrived.resolve();
                await release.promise;
                events.push("ready");
              }
            }
          }
        };
      }
    });

    arenas.preload(arenas.refs.outside);
    try {
      const world = await game.loadLevel(async () => new World({
        arenas,
        persistentObjects: World.of([[CameraProbe, {}]])
      }));

      const actor = world.objects.get(CameraProbe.kind, 0)! as InstanceType<typeof CameraProbe>;
      const outside = world.arenas.getByRef(arenas.refs.outside)!;
      actor.status.events.suspendChange.on((paused) => events.push(paused ? "suspend" : "resume"));
      const cancelled = await outside.transitionTo(arenas.refs.inside, actor, { beforeLeave: () => false });
      const transition = outside.transitionTo(arenas.refs.inside, actor, {
        async beforeLeave({ arena }) {
          await Promise.resolve();
          events.push(`leave:${arena.loaded}`);
        }
      }).then((ok) => {
        events.push("finished");
        return ok;
      });

      const duplicate = await outside.transitionTo(arenas.refs.inside, actor);
      await arrived.promise;
      release.resolve();
      return { cancelled, duplicate, completed: await transition, events };
    } finally {
      release.resolve();
      destroy();
    }
  });

  expect(result).toEqual({
    cancelled: false, duplicate: false, completed: true,
    events: ["suspend", "resume", "suspend", "leave:true", "load", "arrive:30:true", "ready", "resume", "finished"]
  });
});

test("transition failures release only the suspension acquired by the transition", async ({ page }) => {
  const scene = await createScene(page);
  const result = await scene.evaluate(async ({ game, Arenas, World, CameraProbe, destroy }) => {
    const arenas = Arenas.declare({
      outside: () => ({ objects: [] }),
      broken: () => { throw new Error("load"); },
      inside: () => ({
        objects: [],
        arrivals: {
          default: {
            spawn: { x: 10, y: 20 },
            afterEnter() { throw new Error("arrival"); }
          }
        }
      })
    });

    arenas.preload(arenas.refs.outside);

    try {
      const world = await game.loadLevel(async () => new World({
        arenas,
        persistentObjects: World.of([[CameraProbe, {}]])
      }));

      const actor = world.objects.get(CameraProbe.kind, 0)! as InstanceType<typeof CameraProbe>;
      const outside = world.arenas.getByRef(arenas.refs.outside)!;
      const { status } = actor;
      const failures: string[] = [];
      const record = (error: Error) => failures.push(error.message + ":" + status.suspended);

      status.suspend();
      await outside.transitionTo(arenas.refs.broken, actor).catch(record);
      status.resume();
      await outside.transitionTo(arenas.refs.inside, actor, {
        beforeLeave() { throw new Error("leave"); }
      }).catch(record);
      await outside.transitionTo(arenas.refs.broken, actor).catch(record);
      await outside.transitionTo(arenas.refs.inside, actor).catch(record);
      return failures;
    } finally {
      destroy();
    }
  });

  expect(result).toEqual(["load:true", "leave:false", "load:false", "arrival:false"]);
});

test("a cancelled transition cannot resume a recycled actor", async ({ page }) => {
  const scene = await createScene(page);
  const result = await scene.evaluate(async ({ game, Arenas, World, CameraProbe, destroy }) => {
    const arenas = Arenas.declare({
      outside: () => ({ objects: [] }),
      inside: () => ({ objects: [], arrivals: { default: { spawn: { x: 10, y: 20 } } } })
    });

    arenas.preload(arenas.refs.outside);

    try {
      const world = await game.loadLevel(async () => new World({ arenas, persistentObjects: [] }));
      const outside = world.arenas.getByRef(arenas.refs.outside)!;
      const pointer = world.createPersistentObject(CameraProbe, {});
      const actor = world.objects.get(...pointer)! as InstanceType<typeof CameraProbe>;
      const release = Promise.withResolvers<void>();
      const transition = outside.transitionTo(arenas.refs.inside, actor, { beforeLeave: () => release.promise });
      world.objects.delete(...pointer);
      const next = world.objects.get(...world.createPersistentObject(CameraProbe, {}))!;
      next.status.suspend();
      release.resolve();
      return { completed: await transition, reused: actor === next, suspended: next.status.suspended };
    } finally {
      destroy();
    }
  });

  expect(result).toEqual({ completed: false, reused: true, suspended: true });
});

test("a preloaded arena shares the world's collision trees", async ({ page }) => {
  const scene = await createScene(page);

  const result = await scene.evaluate(async ({ game, GlobalProbe, createWorld, destroy }) => {
    const world = await game.loadLevel(async () => createWorld());
    const arena = world.arenas.getByRef(world.arenas.refs["start"]!)!;
    const collision = world.findCollisions(0, 0, 20, 20);

    const result = {
      activeArenas: world.arenas.size,
      arenaObjects: arena.size,
      collisionCount: collision.length,
      collisionInArena: collision[0]?.object.arena === arena,
      globalObjects: world.objects.objects[GlobalProbe.kind]?.length
    };

    destroy();

    return result;
  });

  expect(result).toEqual({
    activeArenas: 1,
    arenaObjects: 1,
    collisionCount: 1,
    collisionInArena: true,
    globalObjects: 1
  });
});

test("arrival retains only the destination and listed loaded arenas", async ({ page }) => {
  const scene = await createScene(page);

  const result = await scene.evaluate(async ({ game, Arenas, World, CameraProbe, destroy }) => {
    const arenas = Arenas.declare({
      outside: () => ({ objects: [], arrivals: { default: { spawn: { x: 10, y: 10 } } } }),
      music: () => ({ objects: [] }),
      unopened: () => ({ objects: [] }),
      inside: (): ArenaDefinition => ({
        objects: [],
        arrivals: { default: { spawn: { x: 30, y: 30 } } },
        keepLoadedOnArrival: [arenas.refs.outside, arenas.refs.music, arenas.refs.unopened]
      })
    });

    arenas.preload(arenas.refs.outside, arenas.refs.music);

    try {
      const world = await game.loadLevel(async () => new World({
        arenas,
        persistentObjects: World.of([[CameraProbe, {}]])
      }));

      const actor = world.objects.get(CameraProbe.kind, 0)! as InstanceType<typeof CameraProbe>;
      const outside = world.arenas.getByRef(arenas.refs.outside)!;
      const music = world.arenas.getByRef(arenas.refs.music)!;
      const dynamic = await world.arenas.loadArena(() => ({ objects: [] }));
      const disabled = await world.arenas.loadArena(() => ({ objects: [] }));
      await world.arenas.unloadArena(disabled);

      await outside.transitionTo(arenas.refs.inside, actor);
      const inside = world.arenas.getByRef(arenas.refs.inside)!;
      const afterEnter = {
        outsideLoaded: outside.loaded,
        insideLoaded: inside.loaded,
        musicLoaded: music.loaded,
        dynamicSuspended: dynamic.unloaded,
        unopened: world.arenas.getByRef(arenas.refs.unopened) == null
      };

      await inside.transitionTo(arenas.refs.outside, actor);
      return {
        afterEnter,
        dynamicRestored: dynamic.loaded,
        insideUnloaded: inside.unloaded,
        musicStillLoaded: music.loaded,
        disabledStillUnloaded: disabled.unloaded
      };

    } finally {
      destroy();
    }
  });

  expect(result).toEqual({
    afterEnter: { outsideLoaded: true, insideLoaded: true, musicLoaded: true, dynamicSuspended: true, unopened: true },
    dynamicRestored: true,
    insideUnloaded: true,
    musicStillLoaded: true,
    disabledStillUnloaded: true
  });
});

for (const byRef of [false, true]) {
  test(`late arena loading waits for its group to return (byRef=${byRef})`, async ({ page }) => {
    const scene = await createScene(page);

    const result = await scene.evaluate(async ({ game, Arenas, World, ArenaProbe, CameraProbe, destroy }, byRef) => {
      const release = Promise.withResolvers<void>();
      const arenas = Arenas.declare({
        outside: () => ({ objects: [], arrivals: { default: { spawn: { x: 10, y: 10 } } } }),
        inside: () => ({ objects: [], arrivals: { default: { spawn: { x: 30, y: 30 } } }, keepLoadedOnArrival: [] }),
        late: async () => {
          await release.promise;
          return { objects: World.of([[ArenaProbe, { bbox: [0, 0, 20, 20] }]]) };
        }
      });

      arenas.preload(arenas.refs.outside);

      try {
        const world = await game.loadLevel(async () => new World({
          arenas,
          persistentObjects: World.of([[CameraProbe, {}]])
        }));

        const actor = world.objects.get(CameraProbe.kind, 0)! as InstanceType<typeof CameraProbe>;
        const outside = world.arenas.getByRef(arenas.refs.outside)!;
        const loading = world.arenas.loadArena(byRef ? arenas.refs.late : arenas.refs.late.source);

        await outside.transitionTo(arenas.refs.inside, actor);
        const inside = world.arenas.getByRef(arenas.refs.inside)!;
        release.resolve();

        const late = await loading;
        const whileInside = { suspended: late.unloaded, collisions: world.findCollisions(0, 0, 20, 20).length };

        await inside.transitionTo(arenas.refs.outside, actor);

        return {
          whileInside,
          restored: late.loaded,
          collisionsAfterReturn: world.findCollisions(0, 0, 20, 20).length
        };

      } finally {
        release.resolve();
        destroy();
      }
    }, byRef);

    expect(result).toEqual({ whileInside: { suspended: true, collisions: 0 }, restored: true, collisionsAfterReturn: 1 });
  });
}

test("a direct exit restores the destination group and skips intermediate interiors", async ({ page }) => {
  const scene = await createScene(page);

  const result = await scene.evaluate(async ({ game, Arenas, World, CameraProbe, destroy }) => {
    const arenas = Arenas.declare({
      street: () => ({ objects: [], arrivals: { default: { spawn: { x: 10, y: 10 } } } }),
      background: () => ({ objects: [] }),
      shop: () => ({ objects: [], arrivals: { default: { spawn: { x: 20, y: 20 } } }, keepLoadedOnArrival: [] }),
      basement: () => ({ objects: [], arrivals: { default: { spawn: { x: 30, y: 30 } } }, keepLoadedOnArrival: [] })
    });

    arenas.preload(arenas.refs.background, arenas.refs.street);

    try {
      const world = await game.loadLevel(async () => new World({
        arenas,
        persistentObjects: World.of([[CameraProbe, {}]])
      }));

      const actor = world.objects.get(CameraProbe.kind, 0)! as InstanceType<typeof CameraProbe>;
      const street = world.arenas.getByRef(arenas.refs.street)!;
      const background = world.arenas.getByRef(arenas.refs.background)!;

      await street.transitionTo(arenas.refs.shop, actor);
      const shop = world.arenas.getByRef(arenas.refs.shop)!;
      const shopExtension = await world.arenas.loadArena(() => ({ objects: [] }));

      await shop.transitionTo(arenas.refs.basement, actor);
      const basement = world.arenas.getByRef(arenas.refs.basement)!;

      await basement.transitionTo(arenas.refs.street, actor);
      const afterDirectExit = [...world.arenas].every((arena) => arena === street || arena === background) &&
        street.loaded && background.loaded;

      await street.transitionTo(arenas.refs.shop, actor);

      return {
        afterDirectExit,
        afterShopReentry: { shop: shop.loaded, extension: shopExtension.loaded, basement: basement.loaded, street: street.loaded }
      };

    } finally {
      destroy();
    }
  });

  expect(result).toEqual({ afterDirectExit: true, afterShopReentry: { shop: true, extension: true, basement: false, street: false } });
});

test("a transition waits for a queued destroy and uses the replacement arrival", async ({ page }) => {
  const scene = await createScene(page);
  const result = await scene.evaluate(async ({ game, Arenas, World, GlobalProbe, destroy }) => {
    let preparations = 0;
    const arenas = Arenas.declare({
      outside: () => ({ objects: [] }),
      inside: () => ({
        objects: [],
        arrivals: { default: { spawn: { x: ++preparations * 100, y: 30 } } }
      })
    });

    arenas.preload(arenas.refs.outside, arenas.refs.inside);

    try {
      const world = await game.loadLevel(async () => new World({
        arenas, persistentObjects: World.of([[GlobalProbe, {}]])
      }));

      const actor = world.objects.get(GlobalProbe.kind, 0)!;
      const outside = world.arenas.getByRef(arenas.refs.outside)!;
      const inside = world.arenas.getByRef(arenas.refs.inside)!;
      const destroying = world.arenas.destroyArena(inside);
      const arrived = await outside.transitionTo(arenas.refs.inside, actor);
      await destroying;

      const replacement = world.arenas.getByRef(arenas.refs.inside);
      return { arrived, preparations, x: actor.x, destroyed: inside.destroyed, loaded: replacement?.loaded };
    } finally {
      destroy();
    }
  });

  expect(result).toEqual({ arrived: true, preparations: 2, x: 200, destroyed: true, loaded: true });
});

test("destroying the destination during a transition cancels the prepared arrival", async ({ page }) => {
  const scene = await createScene(page);
  const result = await scene.evaluate(async ({ game, Arenas, World, GlobalProbe, destroy }) => {
    const arenas = Arenas.declare({
      outside: () => ({ objects: [] }),
      inside: () => ({ objects: [], arrivals: { default: { spawn: { x: 100, y: 30 } } } })
    });

    arenas.preload(arenas.refs.outside, arenas.refs.inside);

    try {
      const world = await game.loadLevel(async () => new World({
        arenas, persistentObjects: World.of([[GlobalProbe, {}]])
      }));

      const actor = world.objects.get(GlobalProbe.kind, 0)!;
      const outside = world.arenas.getByRef(arenas.refs.outside)!;
      const inside = world.arenas.getByRef(arenas.refs.inside)!;
      const transition = outside.transitionTo(arenas.refs.inside, actor);
      await world.arenas.destroyArena(inside);

      return {
        arrived: await transition,
        outside: outside.loaded,
        count: world.arenas.size,
        x: actor.x,
        suspended: actor.status.suspended
      };
    } finally {
      destroy();
    }
  });

  expect(result).toEqual({ arrived: false, outside: true, count: 1, x: 0, suspended: false });
});

test("a transition and a concurrent load share preparation for the same ref", async ({ page }) => {
  const scene = await createScene(page);

  const result = await scene.evaluate(async ({ game, Arenas, World, CameraProbe, destroy }) => {
    const started = Promise.withResolvers<void>();
    const release = Promise.withResolvers<void>();
    let preparations = 0;
    const arenas = Arenas.declare({
      outside: () => ({ objects: [] }),
      inside: async () => {
        preparations++;
        started.resolve();
        await release.promise;
        return { objects: [], arrivals: { default: { spawn: { x: 25, y: 30 } } } };
      }
    });

    arenas.preload(arenas.refs.outside);

    try {
      const world = await game.loadLevel(async () => new World({
        arenas,
        persistentObjects: World.of([[CameraProbe, {}]])
      }));

      const actor = world.objects.get(CameraProbe.kind, 0)! as InstanceType<typeof CameraProbe>;
      const outside = world.arenas.getByRef(arenas.refs.outside)!;
      const transition = outside.transitionTo(arenas.refs.inside, actor);
      await started.promise;

      const loading = world.arenas.loadArena(arenas.refs.inside);
      release.resolve();

      const [, inside] = await Promise.all([transition, loading]);
      return {
        preparations,
        sameArena: inside === world.arenas.getByRef(arenas.refs.inside),
        activeArenas: world.arenas.size,
        arrived: actor.y === 30
      };

    } finally {
      release.resolve();
      destroy();
    }
  });

  expect(result).toEqual({ preparations: 1, sameArena: true, activeArenas: 1, arrived: true });
});

test("a preloaded arena source can access the world's arena manager", async ({ page }) => {
  const scene = await createScene(page);

  const accessed = await scene.evaluate(async ({ game, Arenas, World, destroy }) => {
    let sourceSawManager = false;

    const declaration = Arenas.declare({
      start: () => {
        sourceSawManager = world.arenas.refs["start"] === declaration.refs.start;
        return { objects: [] };
      }
    });

    declaration.preload(declaration.refs.start);
    const world = new World({ persistentObjects: [], arenas: declaration });
    await game.loadLevel(async () => world);

    destroy();

    return sourceSawManager;
  });

  expect(accessed).toBe(true);
});

test("declared arena refs reuse and restore the same arena", async ({ page }) => {
  const scene = await createScene(page);

  const result = await scene.evaluate(async ({ game, Arena, Arenas, World, ArenaProbe, destroy }) => {
    const arenas = Arenas.declare({
      start: () => ({ objects: [[ArenaProbe, { bbox: [0, 0, 20, 20] }]] }),
      next: () => ({ objects: [[ArenaProbe, { bbox: [40, 0, 60, 20] }]] })
    });

    arenas.preload(arenas.refs.start);

    const world = await game.loadLevel(async () => new World({ persistentObjects: [], arenas }));
    const start = world.arenas.getByRef(arenas.refs.start)!;
    const sameStart = await world.arenas.loadArena(arenas.refs.start);
    const next = await world.arenas.loadArena(arenas.refs.next);

    await world.arenas.unloadArena(next);
    const [restored, concurrent] = await Promise.all([
      world.arenas.loadArena(arenas.refs.next),
      world.arenas.loadArena(arenas.refs.next)
    ]);

    const dynamic = await world.arenas.loadArena(arenas.refs.next.source);
    const externalRef = Arena.ref(arenas.refs.next.source);
    const external = await world.arenas.loadArena(externalRef);
    const sameExternal = await world.arenas.loadArena(externalRef);

    const result = {
      preloaded: start.loaded,
      sameStart: sameStart === start,
      sameNext: restored === next && concurrent === next,
      dynamicIsSeparate: dynamic !== next,
      externalRefIsStable: external === sameExternal && external !== next,
      activeArenas: world.arenas.size
    };

    destroy();

    return result;
  });

  expect(result).toEqual({
    preloaded: true,
    sameStart: true,
    sameNext: true,
    dynamicIsSeparate: true,
    externalRefIsStable: true,
    activeArenas: 4
  });
});

test("an arena declaration creates independent managers for each world", async ({ page }) => {
  const scene = await createScene(page);

  const result = await scene.evaluate(async ({ game, Arenas, World, ArenaProbe, destroy }) => {
    const declaration = Arenas.declare({
      start: () => ({ objects: [[ArenaProbe, { bbox: [0, 0, 20, 20] }]] })
    });

    declaration.preload(declaration.refs.start);

    const first = await game.loadLevel(async () => new World({ persistentObjects: [], arenas: declaration }));
    const firstArena = first.arenas.getByRef(declaration.refs.start)!;
    const second = await game.loadLevel(async () => new World({ persistentObjects: [], arenas: declaration }));

    const result = {
      separateManagers: first.arenas !== second.arenas,
      firstArenaDestroyed: firstArena.destroyed,
      secondArenaLoaded: second.arenas.getByRef(declaration.refs.start)?.loaded === true
    };

    destroy();

    return result;
  });

  expect(result).toEqual({ separateManagers: true, firstArenaDestroyed: true, secondArenaLoaded: true });
});

test("loading a ref waits for a queued unload", async ({ page }) => {
  const scene = await createScene(page);

  const result = await scene.evaluate(async ({ game, createWorld, destroy }) => {
    const world = await game.loadLevel(async () => createWorld());
    const ref = world.arenas.refs["start"]!;
    const arena = world.arenas.getByRef(ref)!;

    const unloading = world.arenas.unloadArena(arena);
    const loading = world.arenas.loadArena(ref);
    const restored = await loading;
    await unloading;

    const result = { sameArena: restored === arena, loaded: restored.loaded };
    destroy();

    return result;
  });

  expect(result).toEqual({ sameArena: true, loaded: true });
});

test("loading a ref waits for a queued destroy and creates one replacement", async ({ page }) => {
  const scene = await createScene(page);

  const result = await scene.evaluate(async ({ game, createWorld, destroy }) => {
    const world = await game.loadLevel(async () => createWorld());
    const ref = world.arenas.refs["start"]!;
    const arena = world.arenas.getByRef(ref)!;

    const destroying = world.arenas.destroyArena(arena);
    const [replacement, concurrent] = await Promise.all([
      world.arenas.loadArena(ref),
      world.arenas.loadArena(ref)
    ]);

    await destroying;

    const result = {
      oldArenaDestroyed: arena.destroyed,
      newArenaLoaded: replacement.loaded,
      differentArena: replacement !== arena,
      sharedReplacement: replacement === concurrent
    };

    destroy();

    return result;
  });

  expect(result).toEqual({
    oldArenaDestroyed: true,
    newArenaLoaded: true,
    differentArena: true,
    sharedReplacement: true
  });
});

test("arenas can overlap and unload independently", async ({ page }) => {
  const scene = await createScene(page);

  const result = await scene.evaluate(async ({ game, ArenaProbe, GlobalProbe, createWorld, destroy }) => {
    const world = await game.loadLevel(async () => createWorld());
    const first = world.arenas.getByRef(world.arenas.refs["start"]!)!;

    const second = await world.arenas.loadArena(() => ({
      objects: [[ArenaProbe, { bbox: [10, 0, 30, 20] }]]
    }));

    const collisionsBefore = world.findCollisions(10, 0, 20, 20).length;
    await world.arenas.unloadArena(first);

    const result = {
      collisionsBefore,
      collisionsAfter: world.findCollisions(10, 0, 20, 20).length,
      firstUnloaded: first.unloaded,
      startPreserved: world.arenas.getByRef(world.arenas.refs["start"]!) === first,
      secondAlive: !second.destroyed,
      globalAlive: world.objects.objects[GlobalProbe.kind]?.length === 1,
      activeArenas: world.arenas.size
    };

    destroy();

    return result;
  });

  expect(result).toEqual({
    collisionsBefore: 2,
    collisionsAfter: 1,
    firstUnloaded: true,
    startPreserved: true,
    secondAlive: true,
    globalAlive: true,
    activeArenas: 1
  });
});

test("composed children belong to their parent's arena", async ({ page }) => {
  const scene = await createScene(page);

  const result = await scene.evaluate(async ({ game, ChildProbe, CompositeProbe, createWorld, destroy }) => {
    const world = await game.loadLevel(async () => createWorld());
    const arena = await world.arenas.loadArena(() => ({ objects: [[CompositeProbe, {}]] }));
    const child = world.objects.objects[ChildProbe.kind]?.buffer[0];

    const childInArena = child?.arena === arena;
    const objectsBefore = arena.size;

    await world.arenas.unloadArena(arena);

    const result = {
      childInArena,
      objectsBefore,
      childDestroyed: child?.destroyed,
      arenaEmpty: arena.size === 0,
      poolEmpty: world.objects.objects[ChildProbe.kind]?.length === 0
    };

    destroy();

    return result;
  });

  expect(result).toEqual({
    childInArena: true,
    objectsBefore: 2,
    childDestroyed: true,
    arenaEmpty: true,
    poolEmpty: true
  });
});

test("a failed preloaded arena leaves the previous level active", async ({ page }) => {
  const scene = await createScene(page);

  const result = await scene.evaluate(async ({ game, World, Arenas, createWorld, destroy }) => {
    const previous = await game.loadLevel(async () => createWorld());

    game.camera.x = 48;

    let message = "";

    try {
      await game.loadLevel(async () => {
        const arenas = Arenas.declare({ start: async () => {
          throw new Error("arena failed");
        } });

        arenas.preload(arenas.refs.start);
        return new World({ persistentObjects: [], arenas });
      });

    } catch (err) {
      message = err instanceof Error ? err.message : String(err);
    }

    const result = {
      message,
      sameWorld: game.world === previous,
      previousAlive: !previous.destroyed,
      cameraX: game.camera.x,
      collisions: previous.findCollisions(0, 0, 20, 20).length
    };

    destroy();

    return result;
  });

  expect(result).toEqual({
    message: "arena failed",
    sameWorld: true,
    previousAlive: true,
    cameraX: 48,
    collisions: 1
  });
});

test("a partially created arena rolls back all its objects", async ({ page }) => {
  const scene = await createScene(page);

  const result = await scene.evaluate(async ({ game, ArenaProbe, FailingArenaProbe, createWorld, destroy }) => {
    const world = await game.loadLevel(async () => createWorld());

    let message = "";

    try {
      await world.arenas.loadArena(() => ({
        objects: [
          [ArenaProbe, { bbox: [50, 0, 70, 20] }],
          [FailingArenaProbe, {}]
        ]
      }));

    } catch (err) {
      message = err instanceof Error ? err.message : String(err);
    }

    const result = {
      message,
      activeArenas: world.arenas.size,
      rolledBackCollision: world.findCollisions(50, 0, 70, 20).length === 0,
      startStillPresent: world.findCollisions(0, 0, 20, 20).length === 1
    };

    destroy();

    return result;
  });

  expect(result).toEqual({
    message: "arena object failed",
    activeArenas: 1,
    rolledBackCollision: true,
    startStillPresent: true
  });
});

test("loading another level unloads its arenas and global objects", async ({ page }) => {
  const scene = await createScene(page);

  const result = await scene.evaluate(async ({ game, createWorld, destroy }) => {
    const first = await game.loadLevel(async () => createWorld());
    const oldArena = first.arenas.getByRef(first.arenas.refs["start"]!)!;
    const next = await game.loadLevel(async () => createWorld(50));

    const result = {
      oldWorldDestroyed: first.destroyed,
      oldArenaDestroyed: oldArena.destroyed,
      oldPoolEmpty: Object.values(first.objects.objects).every((store) => store.length === 0),
      newWorldActive: game.world === next,
      oldCollisionAbsent: next.findCollisions(0, 0, 20, 20).length === 0,
      newCollisionPresent: next.findCollisions(50, 0, 70, 20).length === 1
    };

    destroy();

    return result;
  });

  expect(result).toEqual({
    oldWorldDestroyed: true,
    oldArenaDestroyed: true,
    oldPoolEmpty: true,
    newWorldActive: true,
    oldCollisionAbsent: true,
    newCollisionPresent: true
  });
});

test("destroying the previous level keeps the new camera target", async ({ page }) => {
  const scene = await createScene(page);

  const result = await scene.evaluate(async ({ game, World, CameraProbe, destroy }) => {
    const createWorld = () => new World({ persistentObjects: [[CameraProbe, { x: 10 }]] });

    const first = await game.loadLevel(async () => createWorld());
    const firstTarget = game.camera.target;

    await game.loadLevel(async () => createWorld());

    const result = {
      firstWorldDestroyed: first.destroyed,
      newTargetAlive: game.camera.target?.destroyed === false,
      targetReplaced: game.camera.target !== firstTarget
    };

    destroy();

    return result;
  });

  expect(result).toEqual({
    firstWorldDestroyed: true,
    newTargetAlive: true,
    targetReplaced: true
  });
});

test("a failing world destructor still unloads its arena", async ({ page }) => {
  const scene = await createScene(page);

  const result = await scene.evaluate(async ({ game, createWorld, destroy }) => {
    const world = await game.loadLevel(async () => createWorld());
    const arena = world.arenas.getByRef(world.arenas.refs["start"]!)!;

    world.onDestroy(() => {
      throw new Error("destructor failed");
    });

    let message = "";

    try {
      world.destroy();

    } catch (err) {
      message = err instanceof Error ? err.message : String(err);
    }

    const result = {
      message,
      arenaDestroyed: arena.destroyed,
      poolEmpty: Object.values(world.objects.objects).every((store) => store.length === 0)
    };

    destroy();

    return result;
  });

  expect(result).toEqual({
    message: "destructor failed",
    arenaDestroyed: true,
    poolEmpty: true
  });
});

async function createScene(page: Page): Promise<JSHandle<fixture.ArenaScene>> {
  await page.goto("/tests/fixture.html");

  return page.evaluateHandle(async (url) => {
    const { createArenaScene } = await import(url) as typeof fixture;
    return createArenaScene();
  }, "/src/engine/game/tests/arena-fixture.ts");
}
