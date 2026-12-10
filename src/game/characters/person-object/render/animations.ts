import { MovementPose } from "#game/characters/person-object/motion/types";

import type { PersonObject } from "#game/characters/person-object";

export const animationByPose = {
  [MovementPose.Idle]: "stay",
  [MovementPose.Running]: "run",
  [MovementPose.Sneaking]: "sneak",
  [MovementPose.SprintWarmup]: "sprintStart",
  [MovementPose.Sprinting]: "sprint",
  [MovementPose.Braking]: "stop",
  [MovementPose.FastBraking]: "fastStop",
  [MovementPose.Jumping]: "jump",
  [MovementPose.BoostedJump]: "flyForward",
  [MovementPose.TakingOff]: "takeoff",
  [MovementPose.Hovering]: "fly",
  [MovementPose.FlyingForward]: "flyForward",
  [MovementPose.FlightEnded]: "flyEnd",
  [MovementPose.Falling]: "fall",
  [MovementPose.FallingAfterFlight]: "flyFall",
  [MovementPose.SoftLanding]: "down",
  [MovementPose.HardLanding]: "land"
} satisfies Record<MovementPose, keyof PersonObject["animations"]>;
