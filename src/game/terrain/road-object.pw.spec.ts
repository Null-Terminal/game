import { expect, test } from "@playwright/test";

import { createInteractionScene } from "#game/tests/browser";

import type * as roadModule from "#game/terrain/road-object";

test("the asphalt sprite draws the road and provides its collision and sounds", async ({ page }) => {
  const scene = await createInteractionScene(page);
  const result = await scene.evaluate(async ({ canvas, player, destroy }) => {
    const roadUrl = "/src/game/terrain/road-object.ts";
    const { asphaltRoad, RoadObject } = await import(roadUrl) as typeof roadModule;

    try {
      const { world } = player;
      const pointer = world.createPersistentObject(RoadObject, { ...asphaltRoad, name: "Endless road" });
      const road = world.objects.get(...pointer);
      if (!(road instanceof RoadObject)) {
        throw new Error("Road was not created");
      }

      const { asphalt, support, sidewalk, fog, debris } = road.refs;
      if (asphalt == null || support == null || sidewalk == null || fog == null || debris == null) {
        throw new Error("Road components were not created");
      }

      const sprite = asphaltRoad.asphalt.show;
      const contacts = [-1000, 1000].map((x) => {
        const hit = world.findCollisions(x, 200, x + 10, 255).find(({ object }) => object === support);
        return hit == null ? null : { bottom: hit.bbox[1], top: hit.bbox[3] };
      });

      const sounds: string[] = [];
      player.sound.play = (sound) => {
        if (sound === sprite.sounds["landing"]) {
          sounds.push("landing");
        }
        if (sound === sprite.sounds["footstep"]) {
          sounds.push("footstep");
        }
        return 1;
      };

      player.y = 300;
      player.stats.vy = -400;
      player.move(0, -70, 1 / 60);
      const groundY = player.y;

      player.stats.vy = 0;
      player.stats.vx = 200;
      player.move(5, -1, 1 / 60);
      canvas.width = 1800;
      const ctx = canvas.canvas.getContext("2d")!;
      const frame = { ctx: canvas.context, delta: 1 / 60, now: 1000 };
      const drawOrder: string[] = [];
      const drawRoad = asphalt.render.drawBitmap.bind(asphalt.render);
      const drawSidewalk = sidewalk.render.drawBitmap.bind(sidewalk.render);
      asphalt.render.drawBitmap = (payload) => {
        drawOrder.push("road");
        drawRoad(payload);
      };
      sidewalk.render.drawBitmap = (payload) => {
        drawOrder.push("sidewalk");
        drawSidewalk(payload);
      };

      canvas.events.background.emit(frame);
      canvas.events.ui.emit(frame);
      canvas.events.afterRender.emit();

      const tile = sprite.getSpriteFrame(0).getBitmap();
      const pixels = ctx.getImageData(0, canvas.height - 1, canvas.width, 1).data;
      const visibleTiles = [10, tile.width + 10, 2 * tile.width + 10].every((x) => pixels[x * 4 + 3] === 255);

      return { contacts, groundY, sounds, visibleTiles, drawOrder, sameSprite: asphalt.animation.nowPlaying === sprite };
    } finally {
      destroy();
    }
  });

  for (const contact of result.contacts) {
    expect(contact?.bottom).toBeCloseTo(180, 0);
    expect(contact?.top).toBe(245);
  }
  expect(result.groundY).toBeCloseTo(245, 2);
  expect(result.sounds).toEqual(["landing", "footstep"]);
  expect(result.visibleTiles).toBe(true);
  expect(result.drawOrder).toEqual(["road", "sidewalk"]);
  expect(result.sameSprite).toBe(true);
});

test("a finite road with only a surface stops drawing and colliding at its horizontal edges", async ({ page }) => {
  const scene = await createInteractionScene(page);

  const result = await scene.evaluate(async ({ game, canvas, destroy }) => {
    const roadUrl = "/src/game/terrain/road-object.ts";
    const { asphaltRoad, RoadObject } = await import(roadUrl) as typeof roadModule;

    try {
      const { world, camera } = game;
      const options: roadModule.RoadOptions = {
        asphalt: { ...asphaltRoad.asphalt, bbox: [100, 0, 1100, 245] }
      };

      const pointer = world.createPersistentObject(RoadObject, options);
      const road = world.objects.get(...pointer);
      if (!(road instanceof RoadObject)) {
        throw new Error("Road was not created");
      }

      const { support } = road.refs;
      if (support == null) {
        throw new Error("Road support was not created");
      }

      game.settings.set("dynamicEffects", false);
      canvas.width = 1400;
      camera.x = 35;
      camera.y = 0;
      const ctx = canvas.canvas.getContext("2d")!;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      canvas.events.background.emit({ ctx: canvas.context, delta: 1 / 60, now: 1000 });

      const xPositions = [80, 110, 1090, 1120];
      const y = canvas.height - 20 + Math.round(camera.y);
      const drawn = xPositions.map((x) => ctx.getImageData(x - Math.round(camera.x), y, 1, 1).data[3] === 255);
      const solid = xPositions.map((x) => world.findCollisions(x, 200, x + 1, 250)
        .some(({ object }) => object === support));

      return { drawn, solid, children: Object.keys(road.refs) };
    } finally {
      destroy();
    }
  });

  expect(result).toEqual({
    drawn: [false, true, true, false],
    solid: [false, true, true, false],
    children: ["asphalt", "support"]
  });
});
