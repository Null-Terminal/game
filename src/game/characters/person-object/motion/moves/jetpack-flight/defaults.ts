import { takeoff } from "#game/sprites/character/fly";

import type { JetpackFlightSettings } from "#game/characters/person-object/motion/moves/jetpack-flight/types";

export const defaultJetpackFlightSettings: JetpackFlightSettings = {
  targetVerticalSpeed: 350,
  verticalAcceleration: 3400,
  fuelPerStep: 0.1,

  warmupSeconds: takeoff.animation.totalFrameDurationSeconds,
  flightPoseHoldDuration: 120,


  boost: {
    speedMultiplier: 1.6,
    fuelMultiplier: 2
  },


  ignitionVibration: {
    duration: 200,
    strongMagnitude: 0.15,
    weakMagnitude: 0.6
  }
};
