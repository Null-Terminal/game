import type { GameObject } from "#engine/game-objects";

import { PersonObject } from "#game/characters/person-object";

export function isGrounded(_owner: GameObject, actor: GameObject): actor is PersonObject {
  return actor instanceof PersonObject && actor.motion.solid && actor.stats.onGround;
}
