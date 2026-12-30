import { beforeAll, expect, it, vi } from "vitest";

import { cast } from "#utils/cast";

import { AnimationDefinition } from "#lib/animation-definition";

import { LoadedAnimation } from "#engine/animation";
import { registerAnimationDecorator, resolveAnimationDecorators } from "#engine/animation/decorators";

import type { GameObject, ObjectRenderPayload } from "#engine/game-objects";

beforeAll(async () => {
  await import("#engine/prelude");
});

it("composes repeated decorators from JSON and clip settings in declaration order", () => {
  const calls: string[] = [];
  registerAnimationDecorator("trace", (value) => (_, draw) => (frame) => {
    calls.push(String(value));
    draw(frame);
  });

  const definition = AnimationDefinition.fromRaw({
    sprites: [{ x: 0, y: 0, width: 1, height: 1, spriteId: "", duration: 10 }],
    params: {
      decorators: [{ name: "trace", options: "first" }, { name: "trace", options: "second" }],
      clips: { test: { from: 0, to: 0, decorators: [{ name: "trace", options: "outer" }] } }
    }
  });

  const clip = new Map(definition.clips()).get("test")!;
  const loaded = new LoadedAnimation({} as ImageBitmap, clip);
  const draw = loaded.decorator!({} as GameObject, () => calls.push("draw"), vi.fn());
  draw({} as ObjectRenderPayload);

  expect(calls).toEqual(["outer", "second", "first", "draw"]);
  expect(() => registerAnimationDecorator("trace", () => () => () => {})).toThrow("already registered");
});

it.each([
  { name: "translate", options: { x: 3, y: 4 }, elapsed: 0, expected: [6, -8] },
  { name: "translateTo", options: { x: 3, y: 4, duration: 200 }, elapsed: 100, expected: [3, -4] },
  { name: "translateTo", options: { x: 3, y: 4, speed: 10 }, elapsed: 500, expected: [3, -4] },
  { name: "moveTo", options: { x: 113, y: 54, speed: 5 }, elapsed: 500, expected: [1.5, -2] },
  { name: "moveTo", options: { x: 120, duration: 100 }, elapsed: 200, expected: [10, 0] },
  { name: "moveTo", options: { y: 50, speed: 5 }, elapsed: 0, expected: [0, 0] }
])("applies $name with $options at $elapsed ms", ({ name, options, elapsed, expected }) => {
  const translate = vi.fn();
  const frame = cast<ObjectRenderPayload>({
    ctx: { save() {}, restore() {}, translate },
    elapsed, width: 20, scale: 2,
    getScreenX: (factor = 1) => 100 - 30 * factor,
    getScreenY: (factor = 1) => 50 - 20 * factor
  });

  const decorator = resolveAnimationDecorators([{ name, options }])!;
  const draw = vi.fn();
  decorator({} as GameObject, draw, vi.fn())(frame);

  const [dx, dy] = translate.mock.calls[0]!;
  expect(dx).toBeCloseTo(expected[0]!);
  expect(dy).toBeCloseTo(expected[1]!);
  expect(draw).toHaveBeenCalledExactlyOnceWith(frame);
});

it("rejects unknown decorators and invalid options before playback", () => {
  expect(resolveAnimationDecorators()).toBeUndefined();
  for (const [name, options] of [
    ["unknown", {}], ["translate", {}], ["translateTo", { x: 10 }], ["clip", { top: Infinity }],
    ["translateTo", { x: 10, speed: 1, duration: 10 }],
    ["moveTo", { y: 10, speed: 0 }], ["rotate", { angle: NaN }]
  ] as const) {
    expect(() => resolveAnimationDecorators([{ name, options }])).toThrow();
  }
});
