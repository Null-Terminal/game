import type { RunSettings } from "#game/characters/person-object/motion/moves/run/types";

export const defaultRunSettings: RunSettings = {
  speed: 300,

  sprint: {
    speedMultiplier: 2.4,
    fuelPerSecond: 12,
    releaseDelay: 120
  },

  braking: {
    durationSeconds: 0.376,
    fastDurationSeconds: 0.476,
    runningDurationRatio: 0.75,
    landingDecelerationExponent: 2
  }
};
