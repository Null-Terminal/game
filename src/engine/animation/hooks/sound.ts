import type { AnimationEventHook, HookAnimation } from "#engine/animation/hooks/types";

declare module "#lib/animation-definition/types" {
  interface AnimationPlayHooks {
    sound?: string;
  }

  interface AnimationEventHooks {
    sound?: string;
  }
}

export function createSoundHook(animation: HookAnimation, soundName: unknown): AnimationEventHook {
  if (typeof soundName !== "string") {
    throw new TypeError("The sound hook expects the name of a sound in the animation");
  }

  const { sounds } = animation;

  const sound = Object.hasOwn(sounds, soundName) ? sounds[soundName] : undefined;

  if (sound == null || sound.loop) {
    throw new Error(`Sound "${soundName}" must be defined in the animation and played once`);
  }

  return (owner) => {
    if (!owner.destroyed) {
      owner.sound.play(sound);
    }
  };
}
