import { CollisionStatus } from "#engine/game-objects/collision-status";
import { PhysicsObject } from "#engine/game-objects/physics-object";

import type { LoadedSound } from "#engine/audio";
import type { GameObject } from "#engine/game-objects/game-object";
import type { Footsteps, FootstepsVisitorOptions } from "#engine/game-objects/visitors/footsteps/types";

const footstepsByObject = new WeakMap<GameObject, Footsteps>();

export function visitFootsteps(
  actor: GameObject,
  opts: FootstepsVisitorOptions,
  status: CollisionStatus | undefined,
  impactSpeed: number | undefined
) {
  if (!(actor instanceof PhysicsObject)) {
    return;
  }

  const { stats } = actor;

  const supported =
    status === CollisionStatus.BottomCollision ||
    (status === CollisionStatus.NoCollision && stats.onGround);

  if (!supported) {
    return;
  }

  const { priority, landing, step } = opts;

  const hasLanding = landing != null && impactSpeed != null && impactSpeed >= landing.minSpeed;
  const hasStep = step != null && stats.vx !== 0;

  if (!hasLanding && !hasStep) {
    return;
  }

  const footsteps = getFootsteps(actor);

  if (hasLanding && (footsteps.landing == null || priority > footsteps.landing.priority)) {
    footsteps.landing = opts;
  }

  if (hasStep && (footsteps.step == null || priority > footsteps.step.priority)) {
    footsteps.step = opts;
  }
}

function getFootsteps(actor: GameObject): Footsteps {
  const existing = footstepsByObject.get(actor);

  if (existing != null) {
    return existing;
  }

  const footsteps: Footsteps = { step: null, landing: null, playing: null };
  footstepsByObject.set(actor, footsteps);

  actor.onDestroy(actor.canvas.events.afterRender.on(() => syncFootsteps(actor, footsteps)));
  actor.onDestroy(() => {
    if (footsteps.playing != null) {
      actor.sound.stop(footsteps.playing);
    }

    footstepsByObject.delete(actor);
  });

  return footsteps;
}

function syncFootsteps(actor: GameObject, footsteps: Footsteps) {
  const { sleeping } = actor.status;

  const moving = actor.x !== actor.prevX && !sleeping;
  const next = moving ? footsteps.step?.step ?? null : null;
  const landing = footsteps.landing?.landing;

  footsteps.step = null;
  footsteps.landing = null;

  if (!sleeping && landing != null) {
    actor.sound.play(landing.sound);
  }

  if (isSameSound(next, footsteps.playing)) {
    return;
  }

  if (footsteps.playing != null) {
    actor.sound.stop(footsteps.playing);
  }

  footsteps.playing = next;

  if (next != null) {
    actor.sound.play(next);
  }
}

function isSameSound(a: LoadedSound | null, b: LoadedSound | null) {
  if (a === b) {
    return true;
  }

  if (a == null || b == null) {
    return false;
  }

  return a.buffer === b.buffer &&
    a.loop === b.loop &&
    a.volume === b.volume &&
    a.category === b.category &&
    a.effects === b.effects;
}
