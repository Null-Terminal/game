import type { AnimationHook, HookAnimation } from "#engine/animation/hooks/types";
import type { GameObjectSound } from "#engine/game-objects/game-object/sound";

declare module "#lib/animation-definition/types" {
  interface AnimationPlayHooks {
    movementSound?: string;
  }
}

export function movementSound(animation: HookAnimation, soundName: unknown): AnimationHook {
  if (typeof soundName !== "string") {
    throw new TypeError("Movement sound must be the name of a sound in the animation");
  }

  const { sounds } = animation;
  const sound = Object.hasOwn(sounds, soundName) ? sounds[soundName] : undefined;

  if (!sound?.loop) {
    throw new Error(`Movement sound "${soundName}" must be defined in the animation and looped`);
  }

  return (owner) => {
    let { x, y } = owner;
    let playback: GameObjectSound | undefined;

    const subscription = owner.canvas.events.afterRender.on(() => {
      if (owner.x !== x || owner.y !== y) {
        playback ??= owner.sound;
        playback.ensurePlaying(sound);

      } else {
        playback?.stop(sound);
        playback = undefined;
      }

      x = owner.x;
      y = owner.y;
    });

    const syncSubscription = (sleeping: boolean) => {
      if (sleeping) {
        subscription.sleep();

      } else {
        subscription.wake();
      }
    };

    const statusSubscription = owner.status.events.sleepChange.on(syncSubscription);
    syncSubscription(owner.status.sleeping);

    return () => {
      statusSubscription.dispose();
      subscription.dispose();
      playback?.stop(sound);
    };
  };
}
