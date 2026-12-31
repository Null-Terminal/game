import { describe, expect, expectTypeOf, it } from "vitest";

import { AnimationDefinition } from "#lib/animation-definition";

import type { AnimationClip, AnimationOrder, AnimationSettings, SpriteDescriptor } from "#lib/animation-definition";

const frames: SpriteDescriptor[] = [
  { x: 0, y: 0, width: 32, height: 24, duration: 80, spriteId: "idle" },
  { x: 32, y: 0, width: 24, height: 24, duration: 120, spriteId: "move" }
];

describe("AnimationDefinition", () => {
  it("builds independent clips with source frame timings and local hooks", () => {
    const hooks = { frames: { move: { sound: "step" } } };
    const source = new AnimationDefinition({
      sprites: frames,
      params: {
        speed: 2, order: "ping-pong", loopFrom: 1,
        hooks: { play: { sound: "start" } },
        clips: {
          reverse: { from: 1, to: 0, hooks },
          still: { from: 0, to: 0 }
        }
      }
    });

    const restored = AnimationDefinition.fromJSON(decodeURIComponent(source.toDataURL().split(",")[1]!));
    const clips = new Map(restored.clips());
    const reverse = clips.get("reverse")!;
    const still = clips.get("still")!;

    expect([...reverse]).toEqual([frames[1], frames[0]]);
    expect(reverse.params).toMatchObject({ speed: 2, order: "forward", loopFrom: 0, hooks });
    expect([...reverse.clips()]).toEqual([]);
    expect([...still]).toEqual([frames[0]]);
    expect(still.params.hooks).toBeUndefined();
    expect([...restored]).toEqual(frames);
  });

  it("overrides playback settings locally and preserves explicit zero and false values", () => {
    const defaults = {
      speed: 2, scale: 0.5, opacity: 0.8, flipX: true, flipY: false, frameDurationRange: [90, 150] as const
    };

    const overrides = {
      speed: 1, scale: 1.5, opacity: 0, flipX: false, flipY: true, frameDurationRange: [40, 60] as const
    };

    const source = new AnimationDefinition({
      sprites: frames,
      params: {
        ...defaults,
        clips: {
          changed: { from: 0, to: 1, ...overrides },
          inherited: { from: 1, to: 0 }
        }
      }
    });

    const clips = new Map(source.clips());
    expect(clips.get("changed")!.params).toMatchObject(overrides);
    expect(clips.get("inherited")!.params).toMatchObject(defaults);
    expect(source.params).toMatchObject(defaults);
  });

  it.each([
    { from: -1, to: 0 },
    { from: 0, to: 2 },
    { from: 1.5, to: 0 },
    { from: 1, to: 1, loopFrom: 1 }
  ])("rejects invalid clip bounds %o", (clip) => {
    const source = new AnimationDefinition({ sprites: frames, params: { clips: { invalid: clip } } });
    expect(() => [...source.clips()]).toThrow(RangeError);
  });

  it("fills playback defaults without changing the supplied frames", () => {
    const definition = new AnimationDefinition({ sprites: frames });

    expect(definition.params).toMatchObject({
      speed: 1,
      scale: 1,
      opacity: 1,
      loopFrom: 0,
      order: "forward"
    });

    expect(definition.length).toBe(2);
    expect([...definition]).toEqual(frames);
    expect(definition.at(1)?.spriteId).toBe("move");
  });

  it("round-trips its frames and parameters through a data URL", () => {
    const original = new AnimationDefinition({
      sprites: frames,
      params: { order: "ping-pong", speed: 2 }
    });

    const encoded = original.toDataURL().split(",", 2)[1]!;
    const restored = AnimationDefinition.fromJSON(decodeURIComponent(encoded));

    expect(restored.params).toEqual(original.params);
    expect([...restored]).toEqual(frames);
  });

  it("reads TexturePacker frames in their declared order", () => {
    const definition = AnimationDefinition.fromJSON(JSON.stringify({
      frames: {
        idle: { frame: { x: 1, y: 2, w: 12, h: 16 }, duration: 90 },
        run: { frame: { x: 13, y: 2, w: 14, h: 16 }, duration: 60 }
      }
    }));

    expect([...definition]).toEqual([
      { x: 1, y: 2, width: 12, height: 16, duration: 90, spriteId: "" },
      { x: 13, y: 2, width: 14, height: 16, duration: 60, spriteId: "" }
    ]);
  });

  it("allows anchors outside a cropped frame but rejects invalid coordinates and sizes", () => {
    const door = { x: -2, y: 1, width: 10, height: 20 };
    const define = (anchor: typeof door) => new AnimationDefinition({
      sprites: [{ ...frames[0]!, anchors: { door: anchor } }]
    });

    expect(define(door).at(0)?.anchors?.["door"]).toEqual(door);
    expect(() => define({ ...door, x: NaN })).toThrow("door");
    expect(() => define({ ...door, width: -1 })).toThrow("door");
    expect(() => define({ ...door, height: Infinity })).toThrow("door");
  });

  it("requires collision and repeat regions to fit every frame", () => {
    const fitsBoth = { x: 4, y: 2, width: 20, height: 18 };
    const exceedsSecond = { x: 8, y: 2, width: 20, height: 18 };

    expect(() => new AnimationDefinition({
      sprites: frames,
      params: { collisionBounds: fitsBoth, repeat: { width: fitsBoth, height: fitsBoth } }
    })).not.toThrow();

    expect(() => new AnimationDefinition({
      sprites: frames,
      params: { collisionBounds: exceedsSecond }
    })).toThrow(/collisionBounds must fit within every sprite frame/);

    expect(() => new AnimationDefinition({
      sprites: frames,
      params: { repeat: { width: exceedsSecond } }
    })).toThrow(/repeat.width must fit within every sprite frame/);
  });

  it.each(["null", "42", "false", '"text"', "{}", '{"sprites":{}}'])("rejects malformed animation data %s", (json) => {
    expect(() => AnimationDefinition.fromJSON(json)).toThrow('AnimationDefinition: expected object with "sprites" array');
  });

  it("identifies malformed TexturePacker input", () => {
    expect(() => AnimationDefinition.fromJSON('{"frames":null}')).toThrow("AnimationDefinition: TexturePacker parse failed");
  });

  it("allows empty editor definitions only with the default loop index", () => {
    expect(new AnimationDefinition({ sprites: [] }).isEmpty()).toBe(true);
    expect(() => new AnimationDefinition({ sprites: [], params: { loopFrom: 1 } })).toThrow(/loopFrom/);
  });

  it.each([
    { loopFrom: -1 }, { loopFrom: 0.5 }, { loopFrom: frames.length },
    { speed: 0 }, { speed: -1 }, { speed: Infinity },
    { scale: 0 }, { scale: -1 }, { scale: NaN },
    { opacity: -0.1 }, { opacity: 1.1 }, { opacity: NaN },
    { frameDurationRange: [0, 10] }, { frameDurationRange: [10, 5] }, { frameDurationRange: [1, 2.5] }
  ] as const)("validates playback settings for definitions and clips %o", (params) => {
    expect(() => new AnimationDefinition({ sprites: frames, params })).toThrow(RangeError);

    const source = new AnimationDefinition({
      sprites: frames,
      params: { clips: { invalid: { from: 0, to: 1, ...params } } }
    });

    expect(() => [...source.clips()]).toThrow(RangeError);
  });

  it.each([[30], [1, 2, 3], null, "12"].map((range) => ({ range })))("rejects an invalid duration range %o", ({ range }) => {
    const data = { sprites: frames, params: { frameDurationRange: range } };
    expect(() => AnimationDefinition.fromJSON(JSON.stringify(data))).toThrow(/frameDurationRange/);
  });

  it.each([0, -1, Infinity, NaN])("rejects invalid frame duration %s", (duration) => {
    const sprites = [{ ...frames[0]!, duration }];
    expect(() => new AnimationDefinition({ sprites })).toThrow(/Frame 0 duration/);
  });

  it("restricts playback order in TypeScript and validates raw input", () => {
    expectTypeOf<AnimationSettings["order"]>().toEqualTypeOf<AnimationOrder | undefined>();
    expectTypeOf<AnimationClip["order"]>().toEqualTypeOf<AnimationOrder | undefined>();

    expect(() => AnimationDefinition.fromRaw({
      sprites: frames,
      params: { order: "sideways" }
    })).toThrow(/Unknown animation order: sideways/);
  });
});
