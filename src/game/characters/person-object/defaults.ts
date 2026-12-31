import { PhysicsObject } from "#engine/game-objects";

import {
  defaultFallSettings,
  defaultJetpackFlightSettings,
  defaultRunSettings,
  defaultSneakSettings
} from "#game/characters/person-object/motion/moves";

export const defaultPersonStats = {
  ...PhysicsObject.stats,

  speed: defaultRunSettings.speed,
  sneakSpeedMultiplier: defaultSneakSettings.speedMultiplier,
  sprintSpeedMultiplier: defaultRunSettings.sprint.speedMultiplier,
  sprintFuelPerSecond: defaultRunSettings.sprint.fuelPerSecond,

  jump: 2500,

  jetpack: defaultJetpackFlightSettings.targetVerticalSpeed,
  jetpackAcceleration: defaultJetpackFlightSettings.verticalAcceleration,
  jetpackBoostMultiplier: defaultJetpackFlightSettings.boost.speedMultiplier,
  jetpackBoostFuelMultiplier: defaultJetpackFlightSettings.boost.fuelMultiplier,
  usingJetpack: false,
  fuel: 1000,
  fuelMax: 1000,
  fuelPerTick: defaultJetpackFlightSettings.fuelPerStep,

  hp: 100,
  hpMax: 100,
  fallSafe: defaultFallSettings.safeHeight,
  fallDamage: defaultFallSettings.damagePerUnit
};
