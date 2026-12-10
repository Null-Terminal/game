import { fastStop, sprintStart, stop } from "#game/sprites/character/run";

import type { RunSettings } from "#game/characters/person-object/motion/moves/run/types";

export const defaultRunSettings: RunSettings = {
  speed: 300,

  sprint: {
    speedMultiplier: 2.4,
    fuelPerSecond: 12,
    warmupSeconds: sprintStart.animation.totalFrameDurationSeconds,
    releaseDelay: 120
  },

  braking: {
    durationSeconds: stop.animation.totalFrameDurationSeconds,
    fastDurationSeconds: fastStop.animation.totalFrameDurationSeconds,
    runningDurationRatio: 0.75,
    landingDecelerationExponent: 2
  }
};
