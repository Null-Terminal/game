import { describe, expect, it } from "vitest";

import { AnimationDefinition } from "#lib/animation-definition";

import { LoadedAnimation } from "#engine/animation";
import { DecoratedAnimation } from "#engine/animation/decorators";
import { GameObjectRender } from "#engine/game-objects/game-object/render/servant";

import type { RenderPayload } from "#engine/game";
import type { GameObject } from "#engine/game-objects/game-object";
import type { ObjectRenderPayload } from "#engine/game-objects/game-object/render/types";

describe("AnimatedSprite collision bounds", () => {
  it("uses the same center anchor and scale as a separately drawn roof", () => {
    const animation = new LoadedAnimation({} as ImageBitmap, new AnimationDefinition({
      params: { maxWidth: 100, collisionBounds: { x: 10, y: 20, width: 180, height: 70 } },
      sprites: [{ x: 0, y: 0, width: 200, height: 100, duration: 100, spriteId: "" }]
    }));

    const go = { effects: { scale: 2 } } as GameObject;
    using render = new GameObjectRender(go);
    using sprite = render.sprite(animation, { anchorX: "center", anchorY: "center" });

    expect(sprite.options).toMatchObject({ anchorX: "center", anchorY: "center" });
    expect(sprite).toMatchObject({ scale: 2, width: 200, height: 100 });
    expect(sprite.getCollisionBounds(300, 400)).toEqual([210, 360, 390, 430]);

    go.effects.scale = 1;
    expect(sprite).toMatchObject({ scale: 1, width: 100, height: 50 });
    expect(sprite.getCollisionBounds(300, 400)).toEqual([255, 380, 345, 415]);
  });
});

it("reuses sprite payloads by draw depth and releases them after an exception", () => {
  const animation = new LoadedAnimation({} as ImageBitmap, new AnimationDefinition({
    sprites: [{ x: 0, y: 0, width: 10, height: 20, duration: 100, spriteId: "" }]
  }));

  const go = {
    animation: { events: {} },
    effects: { scale: 1 },
    status: { hidden: false },
    game: { camera: { x: 2, y: 3 } }
  } as GameObject;

  const frame = { now: 100, delta: 16, ctx: {} } as RenderPayload;
  const frames: ObjectRenderPayload[] = [];
  using render = new GameObjectRender(go);
  using inner = render.sprite(new DecoratedAnimation(animation, () => (payload) => {
    frames.push(payload);
    if (frames.length === 2) {
      throw new Error("draw failed");
    }
  }));
  using outer = render.sprite(new DecoratedAnimation(animation, () => (payload) => {
    frames.push(payload);
    inner.draw(payload, 50, 60);
    expect(payload).toMatchObject({ x: 8, y: 17, elapsed: 30 });
    expect(payload.getScreenX()).toBe(8);
  }));

  expect(outer.source).toBe(animation);
  expect(outer.options).toEqual({ anchorX: "left", anchorY: "bottom", effects: go.effects, once: false });
  outer.advance(30);
  expect(() => outer.draw(frame, 10, 20)).toThrow("draw failed");
  outer.draw(frame, 10, 20);
  inner.draw(frame, 70, 80);

  expect(frames[0]).not.toBe(frames[1]);
  expect(frames[2]).toBe(frames[0]);
  expect(frames[3]).toBe(frames[1]);
  expect(frames[4]).toBe(frames[0]);
});
