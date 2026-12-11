import type { LoadedSound } from "#engine/audio";
import type { GameObject } from "#engine/game-objects/game-object";
import type { GameObjectVisitor, VisitorAnimation } from "#engine/game-objects/visitors/types";

declare module "#lib/animation-definition/types" {
  interface AnimationVisitors {
    contactSound?: string;
  }
}

const markContactByObject = new WeakMap<GameObject, (sound: LoadedSound) => void>();

export function contactSound(animation: VisitorAnimation): GameObjectVisitor | null {
  const name = animation.animation.params.visitors?.contactSound;

  if (name == null) {
    return null;
  }

  const { sounds } = animation;

  const sound = Object.hasOwn(sounds, name) ? sounds[name] : undefined;

  if (!sound?.loop) {
    throw new Error(`Contact sound "${name}" must be defined in the animation and looped`);
  }

  return (_owner, actor) => {
    if (!actor.status.sleeping) {
      const markContact = markContactByObject.get(actor) ?? trackContact(actor);
      markContact(sound);
    }
  };
}

function trackContact(actor: GameObject) {
  let next: LoadedSound | undefined;
  let playing: LoadedSound | undefined;

  const subscription = actor.canvas.events.afterRender.on(() => {
    const sound = actor.status.sleeping ? undefined : next;
    next = undefined;

    if (sound !== playing) {
      if (playing != null) {
        actor.sound.stop(playing);
      }

      playing = sound;
      if (sound != null) {
        actor.sound.play(sound);
      }
    }

    if (sound == null) {
      subscription.sleep();
    }
  });

  const markContact = (sound: LoadedSound) => {
    next ??= sound;
    subscription.wake();
  };

  markContactByObject.set(actor, markContact);
  actor.onDestroy(() => {
    subscription.dispose();
    markContactByObject.delete(actor);
  });

  return markContact;
}
