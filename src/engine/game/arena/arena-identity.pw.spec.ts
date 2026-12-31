import { expect, test, type JSHandle, type Page } from "@playwright/test";

import type * as fixture from "#engine/game/tests/arena-fixture";

test("world and arenas resolve the same key independently across unloads", async ({ page }) => {
  const scene = await createScene(page);

  const result = await scene.evaluate(async ({ game, World, GlobalProbe, destroy }) => {
    const world = await game.loadLevel(async () => new World({
      persistentObjects: World.of([[GlobalProbe, { key: "shared", x: 10 }]])
    }));

    const persistent = world.getPersistentObjectByKey("shared");
    const arena = await world.arenas.loadArena(() => ({
      objects: World.of([[GlobalProbe, { key: "shared", x: 20 }]])
    }));

    const localX = arena.getObjectByKey("shared")?.x;
    await world.arenas.unloadArena(arena);
    const unloaded = arena.getObjectByKey("shared") == null;
    await world.arenas.restoreArena(arena);

    const result = {
      localX,
      unloaded,
      restoredX: arena.getObjectByKey("shared")?.x,
      persistentX: persistent?.x,
      sameInstance: world.getPersistentObjectByKey("shared") === persistent
    };

    destroy();
    return result;
  });

  expect(result).toEqual({ localX: 20, unloaded: true, restoredX: 20, persistentX: 10, sameInstance: true });
});

test("persistent keys survive pool reindexing and are released before reuse", async ({ page }) => {
  const scene = await createScene(page);

  const result = await scene.evaluate(async ({ game, World, GlobalProbe, destroy }) => {
    const world = await game.loadLevel(async () => new World({ persistentObjects: [] }));
    const first = world.createPersistentObject(GlobalProbe);
    world.createPersistentObject(GlobalProbe, { key: "player" });
    const player = world.getPersistentObjectByKey("player")!;

    world.objects.delete(...first);
    const reindexed = player.poolPointer[1] === 0 && world.getPersistentObjectByKey("player") === player;
    player.destroy();

    const reused = world.createPersistentObject(GlobalProbe, { key: "other" });
    const released = world.getPersistentObjectByKey("player") == null;
    world.createPersistentObject(GlobalProbe, { key: "player" });

    const result = {
      reindexed,
      released,
      reused: world.objects.get(...reused) === player && world.getPersistentObjectByKey("other") === player,
      replaced: world.getPersistentObjectByKey("player")?.options.key === "player"
    };

    destroy();
    return result;
  });

  expect(result).toEqual({ reindexed: true, released: true, reused: true, replaced: true });
});

test("persistent keys reject duplicates and roll back failed creation", async ({ page }) => {
  const scene = await createScene(page);
  const world = await scene.evaluateHandle(async ({ game, createWorld }) => game.loadLevel(async () => createWorld()));

  await expect(scene.evaluate(({ FailingArenaProbe }, world) => {
    world.createPersistentObject(FailingArenaProbe, { key: "probe" });
  }, world)).rejects.toThrow("arena object failed");

  await scene.evaluate(({ GlobalProbe }, world) => world.createPersistentObject(GlobalProbe, { key: "probe" }), world);

  for (const key of ["", "probe"]) {
    await expect(scene.evaluate(({ GlobalProbe }, { world, key }) => {
      world.createPersistentObject(GlobalProbe, { key });
    }, { world, key })).rejects.toThrow("invalid or duplicate key");
  }

  expect(await world.evaluate((world) => world.getPersistentObjectByKey("probe")?.options.key)).toBe("probe");
  await scene.evaluate(({ destroy }) => destroy());
  expect(await world.evaluate((world) => world.getPersistentObjectByKey("probe"))).toBeNull();
});

test("destroying a child keeps its slot while the parent survives", async ({ page }) => {
  const scene = await createScene(page);

  const result = await scene.evaluate(async ({ game, CompositeProbe, ChildProbe, createWorld, destroy }) => {
    const world = await game.loadLevel(async () => createWorld());
    const arena = await world.arenas.loadArena(() => ({ objects: [[CompositeProbe, {}]] }));
    const parent = world.objects.objects[CompositeProbe.kind]!.buffer.find((go) => go.arena === arena);

    if (!(parent instanceof CompositeProbe)) {
      throw new Error("Expected a parent in the arena");
    }

    parent.refs["child"]?.destroy();
    await world.arenas.unloadArena(arena);
    await world.arenas.restoreArena(arena);

    const restored = world.objects.objects[CompositeProbe.kind]!.buffer.find((go) => go.arena === arena);
    const result = {
      parentRestored: restored instanceof CompositeProbe,
      childAbsent: world.objects.objects[ChildProbe.kind]?.length === 0,
      childSlot: arena.serialize().objects["root:0/with%3Achild"]
    };

    destroy();

    return result;
  });

  expect(result).toEqual({
    parentRestored: true,
    childAbsent: true,
    childSlot: { destroyed: true }
  });
});

test("a destroyed parent does not shift the next root slot", async ({ page }) => {
  const scene = await createScene(page);

  const result = await scene.evaluate(async ({
    game, CompositeProbe, ChildProbe, ArenaProbe, World, createWorld, destroy
  }) => {
    const world = await game.loadLevel(async () => createWorld());
    const source = () => ({ objects: World.of([
      [CompositeProbe, {}],
      [ArenaProbe, { bbox: [100, 40, 120, 60] }]
    ]) });

    const arena = await world.arenas.loadArena(source);
    const parent = world.objects.objects[CompositeProbe.kind]!.buffer.find((go) => go.arena === arena)!;
    const sibling = world.objects.objects[ArenaProbe.kind]!.buffer.find((go) => go.arena === arena);

    if (!(sibling instanceof ArenaProbe)) {
      throw new Error("Expected a sibling in the arena");
    }

    parent.destroy();
    sibling.motion.toKinematic();
    sibling.move(25, 0);

    await world.arenas.unloadArena(arena);
    await world.arenas.restoreArena(arena);

    const restoredSibling = world.objects.objects[ArenaProbe.kind]!.buffer.find((go) => go.arena === arena);
    const snapshot = arena.serialize();

    const result = {
      parentAbsent: world.objects.objects[CompositeProbe.kind]?.length === 0,
      childAbsent: world.objects.objects[ChildProbe.kind]?.length === 0,
      siblingX: restoredSibling?.x,
      parentSlot: snapshot.objects["root:0"],
      childSlot: snapshot.objects["root:0/with%3Achild"]
    };

    destroy();

    return result;
  });

  expect(result).toEqual({
    parentAbsent: true,
    childAbsent: true,
    siblingX: 125,
    parentSlot: { destroyed: true },
    childSlot: { destroyed: true }
  });
});

test("explicit keys keep state attached when source entries change order", async ({ page }) => {
  const scene = await createScene(page);

  const result = await scene.evaluate(async ({ game, ArenaProbe, World, createWorld, destroy }) => {
    const world = await game.loadLevel(async () => createWorld());
    let reversed = false;

    const source = () => ({
      objects: reversed ?
        World.of([
          [ArenaProbe, { key: "right", bbox: [50, 40, 70, 60] }],
          [ArenaProbe, { key: "left/door", bbox: [10, 40, 30, 60] }]
        ]) :
        World.of([
          [ArenaProbe, { key: "left/door", bbox: [10, 40, 30, 60] }],
          [ArenaProbe, { key: "right", bbox: [50, 40, 70, 60] }]
        ])
    });

    const arena = await world.arenas.loadArena(source);
    const objects = world.objects.objects[ArenaProbe.kind]!.buffer.filter((go) => go.arena === arena);

    for (const go of objects) {
      if (!(go instanceof ArenaProbe)) {
        throw new Error("Expected a collider in the arena");
      }

      go.motion.toKinematic();
      go.move(go.options.key === "left/door" ? 20 : 40, 0);
    }

    await world.arenas.unloadArena(arena);
    reversed = true;
    await world.arenas.restoreArena(arena);

    const left = arena.getObjectByKey("left/door");
    const right = arena.getObjectByKey("right");

    const result = {
      leftX: left?.x,
      rightX: right?.x,
      keys: Object.keys(arena.serialize().objects).sort()
    };

    destroy();

    return result;
  });

  expect(result).toEqual({
    leftX: 30,
    rightX: 90,
    keys: ["key:left/door", "key:right"]
  });
});

async function createScene(page: Page): Promise<JSHandle<fixture.ArenaScene>> {
  await page.goto("/tests/fixture.html");

  return page.evaluateHandle(async (url) => {
    const { createArenaScene } = await import(url) as typeof fixture;
    return createArenaScene();
  }, "/src/engine/game/tests/arena-fixture.ts");
}
