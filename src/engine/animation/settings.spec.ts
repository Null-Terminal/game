import { expect, expectTypeOf, it } from "vitest";

import { AnimationDefinition } from "#lib/animation-definition";

import type { Animation, AnimationSettings as Settings, RawAnimation } from "#lib/animation-definition";

import { loadAnimation } from "#engine/animation";

import type { LoadSoundOptions } from "#engine/audio";

it("accepts independent settings from each registry in TypeScript", () => {
  const definition = new AnimationDefinition({
    sprites: [],
    params: {
      visitors: { contactSound: "touch" },
      hooks: { play: { movementSound: "walk" }, frames: { landing: { sound: "touch" } } },
      sounds: { walk: { url: "walk.mp3", effects: { fadeIn: { durationMs: 200 } } } },
      clips: { turn: { from: 0, to: 1, decorators: [{ name: "rotate", options: { angle: 1 } }] } }
    }
  });

  expect(definition.params.visitors?.contactSound).toBe("touch");
});

it("keeps registry keys and their settings coupled", () => {
  expectTypeOf<{ visitors: { contactSond: string } }>().not.toMatchTypeOf<Settings>();
  expectTypeOf<{ visitors: { contactSound: number } }>().not.toMatchTypeOf<Settings>();
  expectTypeOf<{ hooks: { play: { sond: string } } }>().not.toMatchTypeOf<Settings>();
  expectTypeOf<{ hooks: { stop: { movementSound: string } } }>().not.toMatchTypeOf<Settings>();
  expectTypeOf<{ hooks: { frames: { landing: { sound: number } } } }>().not.toMatchTypeOf<Settings>();
  expectTypeOf<{ decorators: [{ name: "spin"; options: { angle: number } }] }>().not.toMatchTypeOf<Settings>();
  expectTypeOf<{ decorators: [{ name: "rotate"; options: { x: number } }] }>().not.toMatchTypeOf<Settings>();
  expectTypeOf<{ effects: { fadeInn: number } }>().not.toMatchTypeOf<Pick<LoadSoundOptions, "effects">>();
  expectTypeOf<{ effects: { fadeIn: boolean } }>().not.toMatchTypeOf<Pick<LoadSoundOptions, "effects">>();
});

it("accepts runtime extensions from JSON while preserving inferred sound and clip names", () => {
  const raw = {
    sprites: [],
    params: {
      decorators: [{ name: "external", options: true }],
      sounds: { cue: { url: "cue.mp3", effects: { external: true } } },
      clips: { idle: { from: 0, to: 0 } }
    }
  } satisfies RawAnimation;

  expectTypeOf(raw).not.toMatchTypeOf<Animation>();
  expect(AnimationDefinition.fromRaw(raw).params.decorators).toEqual(raw.params.decorators);

  const _load = () => loadAnimation("sprite.webp", { animation: Promise.resolve({ default: raw }) });
  type Loaded = Awaited<ReturnType<typeof _load>>;
  expectTypeOf<keyof Loaded["clips"]>().toEqualTypeOf<"idle">();
  expectTypeOf<keyof Loaded["sounds"]>().toEqualTypeOf<"cue">();
});

it("checks inline loadAnimation settings even alongside valid keys", () => {
  const _load = () => loadAnimation("sprite.webp", {
    animation: {
      sprites: [],
      params: {
        // @ts-expect-error Опечатка рядом с зарегистрированным визитором
        visitors: { contactSound: "cue", contactSond: "cue" },
        sounds: { cue: { url: "cue.mp3" } },
        clips: { idle: { from: 0, to: 0 } }
      }
    }
  });

  type Loaded = Awaited<ReturnType<typeof _load>>;
  expectTypeOf<keyof Loaded["clips"]>().toEqualTypeOf<"idle">();
  expectTypeOf<keyof Loaded["sounds"]>().toEqualTypeOf<"cue">();
});
