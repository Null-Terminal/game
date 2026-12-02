import { CollisionStatus } from "#engine/game-objects/collision-status";
import { PhysicsObject } from "#engine/game-objects/physics-object";

import type { LoadedSound } from "#engine/audio";
import type { GameObject } from "#engine/game-objects/game-object";
import type { Footsteps, FootstepsVisitorOptions } from "#engine/game-objects/visitors/footsteps/types";

const footstepsByObject = new WeakMap<GameObject, Footsteps>();

export function visitFootsteps(
  go: GameObject,
  opts: FootstepsVisitorOptions,
  status: CollisionStatus | undefined,
  impactSpeed: number | undefined
) {
  if (!(go instanceof PhysicsObject)) {
    return;
  }

  const { stats } = go;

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

  const footsteps = getFootsteps(go);

  if (hasLanding && (footsteps.landing == null || priority > footsteps.landing.priority)) {
    footsteps.landing = opts;
  }

  if (hasStep && (footsteps.step == null || priority > footsteps.step.priority)) {
    footsteps.step = opts;
  }
}

function getFootsteps(go: GameObject): Footsteps {
  const existing = footstepsByObject.get(go);

  if (existing != null) {
    return existing;
  }

  const footsteps: Footsteps = { step: null, landing: null, playing: null };
  footstepsByObject.set(go, footsteps);

  go.onDestroy(go.canvas.events.afterRender.on(() => syncFootsteps(go, footsteps)));
  go.onDestroy(() => {
    if (footsteps.playing != null) {
      go.sound.stop(footsteps.playing);
    }

    footstepsByObject.delete(go);
  });

  return footsteps;
}

function syncFootsteps(go: GameObject, footsteps: Footsteps) {
  const { sleeping } = go.status;

  const moving = go.x !== go.prevX && !sleeping;
  const next = moving ? footsteps.step?.step ?? null : null;
  const landing = footsteps.landing?.landing;

  footsteps.step = null;
  footsteps.landing = null;

  if (!sleeping && landing != null) {
    go.sound.play(landing.sound);
  }

  if (isSameSound(next, footsteps.playing)) {
    return;
  }

  if (footsteps.playing != null) {
    go.sound.stop(footsteps.playing);
  }

  footsteps.playing = next;

  if (next != null) {
    go.sound.play(next);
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
