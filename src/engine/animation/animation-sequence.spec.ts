import { describe, expect, it, vi } from "vitest";

import { cast } from "#utils/cast";

import { AnimationDefinition, type AnimationOrder } from "#lib/animation-definition";

import { AnimationSequence, LoadedAnimation } from "#engine/animation";

describe("AnimationSequence", () => {
  it("counts the return frames of a ping-pong pass", () => {
    expect(createSequence("forward", { loopFrom: 1 }).passLength).toBe(3);
    expect(createSequence("random").passLength).toBe(3);
    expect(createSequence("ping-pong").passLength).toBe(5);
    expect(createSequence("ping-pong", { loopFrom: 1 }).passLength).toBe(4);
  });

  it("checks the frame duration without switching frames", () => {
    const sequence = createSequence("forward", { speed: 2 });
    sequence.advance(50);

    expect(sequence.isFrameElapsed(99)).toBe(false);
    expect(sequence.isFrameElapsed(100)).toBe(true);
    expect(sequence.frameIndex).toBe(1);
  });

  it("plays forward and repeats from the chosen frame", () => {
    const sequence = createSequence("forward", { loopFrom: 1 });

    expect(framesAt(sequence, [0, 100, 200, 300, 400])).toEqual([0, 1, 2, 1, 2]);
  });

  it("returns through the frames in ping-pong order", () => {
    const sequence = createSequence("ping-pong");

    expect(framesAt(sequence, [0, 100, 200, 300, 400, 500])).toEqual([0, 1, 2, 1, 0, 1]);
  });

  it("uses playback speed to determine when the next frame starts", () => {
    const sequence = createSequence("forward", { speed: 2 });

    expect(framesAt(sequence, [0, 49, 50, 99, 100])).toEqual([0, 0, 1, 1, 2]);
  });

  it("starts from a random frame and chooses another at the next boundary", () => {
    const random = vi.spyOn(Math, "random")
      .mockReturnValueOnce(0.8)
      .mockReturnValueOnce(0.1);

    try {
      const sequence = createSequence("random");

      expect(sequence.frameIndex).toBe(2);
      sequence.advance(100);
      expect(sequence.frameIndex).toBe(0);

    } finally {
      random.mockRestore();
    }
  });

  it("emits on the first frame and on frames with a sprite ID", () => {
    const sequence = createSequence("forward", {}, ["", "entered", ""]);

    expect(sequence.shouldEmitEvent).toBe(true);

    sequence.advance(0);
    expect(sequence.shouldEmitEvent).toBe(false);

    sequence.advance(100);
    expect(sequence.shouldEmitEvent).toBe(true);

    sequence.advance(200);
    expect(sequence.shouldEmitEvent).toBe(false);
  });

  it("cannot play a definition without frames", () => {
    const animation = new LoadedAnimation(cast<ImageBitmap>({}), new AnimationDefinition({ sprites: [] }));

    expect(() => new AnimationSequence(animation)).toThrow(/without frames/);
  });
});

function createSequence(
  order: AnimationOrder,
  params: { loopFrom?: number; speed?: number } = {},
  spriteIds: readonly string[] = ["", "", ""]
): AnimationSequence {
  const definition = new AnimationDefinition({
    params: { order, ...params },
    sprites: spriteIds.map((spriteId, index) => ({
      x: index * 10,
      y: 0,
      width: 10,
      height: 10,
      duration: 100,
      spriteId
    }))
  });

  return new AnimationSequence(new LoadedAnimation(cast<ImageBitmap>({}), definition));
}

function framesAt(sequence: AnimationSequence, elapsedTimes: readonly number[]): number[] {
  return elapsedTimes.map((elapsed) => {
    sequence.advance(elapsed);
    return sequence.frameIndex;
  });
}
