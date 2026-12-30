import { MovementPose } from "#game/characters/person-object/motion/types";

import type { PersonObject } from "#game/characters/person-object";

interface PoseAnimation {
  animation: keyof PersonObject["animations"];
  once?: boolean;
}

export const animationByPose: Record<MovementPose, PoseAnimation> = {
  [MovementPose.Idle]: { animation: "stay" },
  [MovementPose.Running]: { animation: "run" },
  [MovementPose.Sneaking]: { animation: "sneak" },
  [MovementPose.SprintWarmup]: { animation: "sprintStart", once: true },
  [MovementPose.Sprinting]: { animation: "sprint" },
  [MovementPose.Braking]: { animation: "stop", once: true },
  [MovementPose.FastBraking]: { animation: "fastStop", once: true },
  [MovementPose.Jumping]: { animation: "jump" },
  [MovementPose.BoostedJump]: { animation: "flyForward" },
  [MovementPose.TakingOff]: { animation: "takeoff", once: true },
  [MovementPose.Hovering]: { animation: "fly" },
  [MovementPose.FlyingForward]: { animation: "flyForward" },
  [MovementPose.FlightEnded]: { animation: "flyEnd" },
  [MovementPose.Falling]: { animation: "fall" },
  [MovementPose.FallingAfterFlight]: { animation: "flyFall" },
  [MovementPose.SoftLanding]: { animation: "down", once: true },
  [MovementPose.HardLanding]: { animation: "land", once: true },
  [MovementPose.TurningToLadder]: { animation: "turnBack", once: true },
  [MovementPose.TurningFromLadder]: { animation: "turnSideways", once: true },
  [MovementPose.LadderIdle]: { animation: "ladderIdle" },
  [MovementPose.Climbing]: { animation: "climbLadder" }
};
