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

  return (_owner, go) => {
    if (!go.status.sleeping) {
      const markContact = markContactByObject.get(go) ?? trackContact(go);
      markContact(sound);
    }
  };
}

function trackContact(go: GameObject) {
  let next: LoadedSound | undefined;
  let playing: LoadedSound | undefined;

  const subscription = go.canvas.events.afterRender.on(() => {
    const sound = go.status.sleeping ? undefined : next;
    next = undefined;

    if (sound !== playing) {
      if (playing != null) {
        go.sound.stop(playing);
      }

      playing = sound;
      if (sound != null) {
        go.sound.play(sound);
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

  markContactByObject.set(go, markContact);
  go.onDestroy(() => {
    subscription.dispose();
    markContactByObject.delete(go);
  });

  return markContact;
}
