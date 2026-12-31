import type { JumpSettings } from "#game/characters/person-object/motion/moves/jump/types";

export const defaultJumpSettings: JumpSettings = {
  bufferSeconds: 0.12,
  turnFlameDuration: 80,

  sprint: {
    launchSpeed: 1150,
    gravityMultiplier: 1.65
  },

  boost: {
    launchSpeed: 1150,
    gravityMultiplier: 1.65,
    minSpeedMultiplier: 2,
    thrustDuration: 120,
    fuelCost: 1.4,
    lateBoostWindow: 65
  }
};
