import { visitFootsteps } from "#engine/game-objects/visitors/footsteps/playback";

import type { GameObjectVisitor, VisitorAnimation } from "#engine/game-objects/visitors/types";
import type { FootstepsVisitorOptions } from "#engine/game-objects/visitors/footsteps/types";

const DEFAULT_MIN_LANDING_SPEED = 200;

export function footsteps(animation: VisitorAnimation): GameObjectVisitor | null {
  const settings = animation.animation.params.visitors?.footsteps;

  if (settings == null) {
    return null;
  }

  const { priority = 0, landing, step } = settings;

  if (!Number.isFinite(priority)) {
    throw new RangeError("Footsteps priority must be a finite number");
  }

  const minSpeed = landing?.minSpeed ?? DEFAULT_MIN_LANDING_SPEED;

  if (!Number.isFinite(minSpeed) || minSpeed < 0) {
    throw new RangeError("Footsteps landing.minSpeed must be a finite non-negative number");
  }

  const { sounds } = animation;
  const stepSound = step == null ? undefined : resolveSound(step.sound);

  if (step != null && !stepSound?.loop) {
    throw new Error(`Footsteps step sound "${step.sound}" must be looped`);
  }

  const opts: FootstepsVisitorOptions = {
    priority,
    landing: landing == null ? undefined : { sound: resolveSound(landing.sound), minSpeed },
    step: stepSound
  };

  return (_owner, actor, status, impactSpeed) =>
    visitFootsteps(actor, opts, status, impactSpeed);

  function resolveSound(name: string) {
    const sound = Object.hasOwn(sounds, name) ? sounds[name] : undefined;

    if (sound == null) {
      throw new Error(`Visitor sound "${name}" is not defined in the animation`);
    }

    return sound;
  }
}
