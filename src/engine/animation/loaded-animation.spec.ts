import { expect, it } from "vitest";

import { AnimationDefinition } from "#lib/animation-definition";

import { AnimationSequence, LoadedAnimation } from "#engine/animation";

it("converts a scaled top-left sprite anchor to world coordinates and back", () => {
  const animation = new LoadedAnimation({} as ImageBitmap, new AnimationDefinition({
    params: { maxWidth: 100 },
    sprites: [{
      x: 0, y: 0, width: 200, height: 80, duration: 100, spriteId: "",
      anchors: { rim: { x: 120, y: 20 } }
    }]
  }));

  const origin = { x: 50, y: -40 };
  const rim = animation.anchor("rim");
  const position = rim.positionFrom(origin);

  expect(rim.offset).toEqual({ x: 60, y: 30 });
  expect(position).toEqual({ x: 110, y: -10 });
  expect(rim.boundsFrom(origin)).toEqual([110, -10, 110, -10]);
  expect(rim.originFrom(position)).toEqual(origin);
  expect(animation.anchor("rim", 0)).toBe(rim);
  expect(() => animation.anchor("absent")).toThrow("absent");
});

it("scales anchor bounds and keeps the top left corner as the reference point", () => {
  const animation = new LoadedAnimation({} as ImageBitmap, new AnimationDefinition({
    params: { scale: 0.5 },
    sprites: [{
      x: 0, y: 0, width: 200, height: 80, duration: 100, spriteId: "",
      anchors: {
        door: { x: 30, y: 10, width: 40, height: 60 },
        floor: { x: 30, y: 70, width: 40 },
        wall: { x: 30, y: 10, height: 60 }
      }
    }]
  }));

  const origin = { x: 10, y: -40 };
  const door = animation.anchor("door");

  expect(door.positionFrom(origin)).toEqual({ x: 25, y: -5 });
  expect(door.originFrom(door.positionFrom(origin))).toEqual(origin);
  expect(door.boundsFrom(origin)).toEqual([25, -35, 45, -5]);
  expect(animation.anchor("floor").boundsFrom(origin)).toEqual([25, -35, 45, -35]);
  expect(animation.anchor("wall").boundsFrom(origin)).toEqual([25, -35, 25, -5]);
});

it("resolves and caches anchors by name and frame", () => {
  const sprite = { x: 0, y: 0, width: 40, height: 30, duration: 100, spriteId: "" };
  const animation = new LoadedAnimation({} as ImageBitmap, new AnimationDefinition({
    sprites: [
      { ...sprite, anchors: { hand: { x: 10, y: 5 }, foot: { x: 15, y: 30 } } },
      { ...sprite, x: 40, height: 20, anchors: { hand: { x: 12, y: 4 } } }
    ]
  }));

  const hand = animation.anchor("hand", 1);
  expect(hand.offset).toEqual({ x: 12, y: 16 });
  expect(animation.anchor("hand", 1)).toBe(hand);
  expect(animation.anchor("hand").offset).toEqual({ x: 10, y: 25 });
  expect(animation.anchor("foot").offset).toEqual({ x: 15, y: 0 });
  expect(() => animation.anchor("foot", 1)).toThrow("foot");
  expect(() => animation.anchor("toString")).toThrow("toString");
  expect(() => animation.anchor("hand", 2)).toThrow(RangeError);
});

it("keeps a fixed horizontal orientation while inheriting vertical reflection", () => {
  const animation = new LoadedAnimation({} as ImageBitmap, new AnimationDefinition({
    params: { flipX: false },
    sprites: [{ x: 0, y: 0, width: 10, height: 10, duration: 100, spriteId: "" }]
  }));

  const effects = { flipX: true, flipY: true };
  const frames = animation.getSpriteFrames(effects);

  expect(frames.get(0).effects).toMatchObject({ flipX: false, flipY: true });
  expect(effects.flipX).toBe(true);
  expect(frames.matches({ flipX: false, flipY: true })).toBe(true);
  expect(animation.getSpriteFrames({ flipY: true })).toBe(frames);
  expect(frames.matches({ flipX: true, flipY: false })).toBe(false);
});

it("applies clip overrides to rendered frames and their timing", () => {
  const definition = new AnimationDefinition({
    sprites: [{ x: 0, y: 0, width: 20, height: 10, duration: 100, spriteId: "" }],
    params: {
      speed: 2, scale: 1, frameDurationRange: [200, 200],
      clips: {
        small: { from: 0, to: 0, scale: 0.5, opacity: 0.3, flipX: false, flipY: true, frameDurationRange: [60, 60] }
      }
    }
  });

  const clip = new Map(definition.clips()).get("small")!;
  const animation = new LoadedAnimation({} as ImageBitmap, clip);
  const frame = animation.getSpriteFrame(0, { flipX: true });
  const sequence = new AnimationSequence(animation);

  expect([frame.width, frame.height]).toEqual([10, 5]);
  expect(frame.effects).toMatchObject({ opacity: 0.3, flipX: false, flipY: true });
  expect(sequence.isFrameElapsed(29)).toBe(false);
  expect(sequence.isFrameElapsed(30)).toBe(true);
});
