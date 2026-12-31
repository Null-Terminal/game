import { MovementPose } from "#game/characters/person-object/motion/types";

import type { personAnimations } from "#game/characters/person-object/animations";

export const collisionAnimationByPose: Partial<Record<MovementPose, keyof typeof personAnimations>> = {
  [MovementPose.Hovering]: "fly",
  [MovementPose.FlyingForward]: "fly",
  [MovementPose.FlightEnded]: "fly",
  [MovementPose.FallingAfterFlight]: "fly"
};
