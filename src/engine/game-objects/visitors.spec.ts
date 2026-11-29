import { beforeAll, expect, it, vi } from "vitest";

import { AnimationDefinition } from "#lib/animation-definition";
import { EventEmitter, handler } from "#lib/event-emitter";

import { LoadedAnimation } from "#engine/animation";
import { ColliderObject, CollisionStatus, registerVisitor } from "#engine/game-objects";
import { runVisitors } from "#engine/game-objects/visitors";

import type { RenderCanvas } from "#engine/game";

beforeAll(async () => {
  await import("#engine/prelude");
});

it("uses registered visitor factories for matching animations loaded afterward", () => {
  const definition = new AnimationDefinition({
    params: { visitors: { testContact: { enabled: true } } },
    sprites: []
  });

  const image = {} as ImageBitmap;
  expect(() => new LoadedAnimation(image, definition)).toThrow('Unknown visitor "testContact"');
  const visit = vi.fn();
  const factory = vi.fn(() => visit);
  const unusedFactory = vi.fn(() => null);

  registerVisitor("testContact", factory);
  registerVisitor("testUnused", unusedFactory);

  const animation = new LoadedAnimation(image, definition);
  const owner = new ColliderObject();
  const visitor = new ColliderObject();
  runVisitors(animation.visitors, owner, visitor, CollisionStatus.BottomCollision, 240);

  expect(factory).toHaveBeenCalledExactlyOnceWith(animation);
  expect(unusedFactory).not.toHaveBeenCalled();
  expect(visit).toHaveBeenCalledExactlyOnceWith(owner, visitor, CollisionStatus.BottomCollision, 240);
});

it("rejects attempts to replace a built-in visitor", () => {
  expect(() => registerVisitor("footsteps", () => null)).toThrow('Visitor "footsteps" is already registered');
});

it("rejects a one-shot sound configured as a step loop", () => {
  const definition = new AnimationDefinition({
    params: { visitors: { footsteps: { step: { sound: "step" } } } },
    sprites: []
  });

  const sounds = { step: { buffer: {} as AudioBuffer, loop: false, volume: 1 } };

  expect(() => new LoadedAnimation({} as ImageBitmap, definition, sounds))
    .toThrow('Footsteps step sound "step" must be looped');
});

it.each([
  [{ sound: "landing" }, 200],
  [{ sound: "landing", minSpeed: 120 }, 120],
  [{ sound: "landing", minSpeed: 0 }, 0]
] as const)("plays the landing sound at the resolved speed threshold", (landing, threshold) => {
  const sound = { buffer: {} as AudioBuffer, loop: false, volume: 1 };
  const definition = new AnimationDefinition({
    params: { visitors: { footsteps: { landing } } },
    sprites: []
  });

  const animation = new LoadedAnimation({} as ImageBitmap, definition, { landing: sound });
  const { owner, visitor, frame, play } = createContactScene();

  runVisitors(animation.visitors, owner, visitor, CollisionStatus.BottomCollision, threshold - 1);
  frame();
  expect(play).not.toHaveBeenCalled();

  runVisitors(animation.visitors, owner, visitor, CollisionStatus.BottomCollision, threshold);
  frame();
  expect(play).toHaveBeenCalledExactlyOnceWith(sound);

  runVisitors(animation.visitors, owner, visitor, CollisionStatus.BottomCollision, undefined);
  frame();
  expect(play).toHaveBeenCalledTimes(1);
});

it("picks a step and a landing independently across three simultaneous contacts", () => {
  const { owner, visitor, frame, play } = createContactScene();
  vi.spyOn(visitor, "stats", "get").mockReturnValue({ ...visitor.stats, onGround: true, vx: 150 });
  visitor.x = 5;

  const dryLanding = { buffer: {} as AudioBuffer, loop: false, volume: 1 };
  const wetLanding = { buffer: {} as AudioBuffer, loop: false, volume: 1 };
  const wetStep = { buffer: {} as AudioBuffer, loop: true, volume: 1 };
  const topStep = { buffer: {} as AudioBuffer, loop: true, volume: 1 };

  const support = new LoadedAnimation({} as ImageBitmap, new AnimationDefinition({
    params: { visitors: { footsteps: { landing: { sound: "dryLanding" } } } },
    sprites: []
  }), { dryLanding });

  const lowerArea = new LoadedAnimation({} as ImageBitmap, new AnimationDefinition({
    params: { visitors: { footsteps: {
      priority: 10,
      landing: { sound: "wetLanding", minSpeed: 300 },
      step: { sound: "wetStep" }
    } } },
    sprites: []
  }), { wetLanding, wetStep });

  const upperArea = new LoadedAnimation({} as ImageBitmap, new AnimationDefinition({
    params: { visitors: { footsteps: { priority: 20, step: { sound: "topStep" } } } },
    sprites: []
  }), { topStep });

  runVisitors(upperArea.visitors, owner, visitor, CollisionStatus.NoCollision, 400);
  runVisitors(lowerArea.visitors, owner, visitor, CollisionStatus.NoCollision, 400);
  runVisitors(support.visitors, owner, visitor, CollisionStatus.BottomCollision, 400);
  expect(play).not.toHaveBeenCalled();
  frame();
  expect(play.mock.calls).toEqual([[wetLanding], [topStep]]);

  play.mockClear();
  runVisitors(support.visitors, owner, visitor, CollisionStatus.BottomCollision, 250);
  runVisitors(lowerArea.visitors, owner, visitor, CollisionStatus.NoCollision, 250);
  runVisitors(upperArea.visitors, owner, visitor, undefined, 250);
  frame();
  expect(play.mock.calls).toEqual([[dryLanding], [wetStep]]);
});

function createContactScene() {
  const owner = new ColliderObject();
  const visitor = new ColliderObject();
  const { events } = new EventEmitter({ afterRender: handler<void>() });
  vi.spyOn(visitor, "canvas", "get").mockReturnValue({ events } as unknown as RenderCanvas);
  const play = vi.spyOn(visitor.sound, "play").mockImplementation(() => {});
  vi.spyOn(visitor.sound, "stop").mockImplementation(() => {});

  return {
    owner,
    visitor,
    play,
    frame: () => events.afterRender.emit()
  };
}
