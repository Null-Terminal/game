import type { FallSettings } from "#game/characters/person-object/motion/moves/fall/types";

export const defaultFallSettings: FallSettings = {
  safeHeight: 200,
  damagePerUnit: 0.05,
  ceilingImpact: {
    damagePerSpeedUnit: 0.01,
    minDamageSpeed: 500
  },

  softLanding: {
    minSpeed: 110
  },

  hardLanding: {
    minHeight: 240,
    minSpeed: 800
  }
};
