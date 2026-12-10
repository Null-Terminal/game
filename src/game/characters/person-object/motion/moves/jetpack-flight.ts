import { Movement } from "#game/characters/person-object/motion/moves/movement";
import { registerJetpackFlightCommands } from "#game/characters/person-object/motion/moves/jetpack-flight/exec";
import { registerJetpackFlightQuestions } from "#game/characters/person-object/motion/moves/jetpack-flight/ask";
import { ThrustDirection } from "#game/characters/person-object/motion/types";

import type { MovementRegistration } from "#game/characters/person-object/motion/types";
import type * as t from "#game/characters/person-object/motion/moves/jetpack-flight/types";

export { defaultJetpackFlightSettings } from "#game/characters/person-object/motion/moves/jetpack-flight/defaults";

export class JetpackFlightMovement extends Movement<t.FlightActor, t.JetpackFlightSettings> {
  get isFlightThrustActive() {
    return this.actor.stats.usingJetpack;
  }

  get isHoldingFlightPose() {
    return this.#flightPoseHoldUntil != null;
  }

  #flightWarmupElapsed = 0;
  #flightPoseHoldUntil: number | null = null;
  #waitForThrustRelease = false;

  register({ ask, exec, go }: MovementRegistration) {
    registerJetpackFlightQuestions(ask, this, go);
    registerJetpackFlightCommands(exec, this);
  }

  reset() {
    this.#waitForThrustRelease = false;
    this.resetFlightWarmup();
    this.clearFlightPoseHold();
  }

  canApplyFlightThrust(thrustRequested: boolean) {
    if (!thrustRequested) {
      this.#waitForThrustRelease = false;
      return false;
    }

    return !this.#waitForThrustRelease && this.actor.stats.fuel > 0;
  }

  interruptAtCeiling(thrustHeld: boolean) {
    this.#waitForThrustRelease = thrustHeld;
    this.actor.stats.usingJetpack = false;
    this.resetFlightWarmup();
    this.clearFlightPoseHold();
  }

  needsFlightWarmup() {
    const { onGround, vx, usingJetpack } = this.actor.stats;
    return onGround && vx === 0 && !usingJetpack && this.#flightWarmupElapsed < this.settings.warmupSeconds;
  }

  isFlightBoosted(sprintHeld: boolean) {
    return this.isFlightThrustActive && sprintHeld;
  }

  warmUpFlight(delta: number) {
    this.#flightWarmupElapsed += delta;
  }

  // Тяга меняет скорость полёта и расходует топливо за шаг
  applyFlightThrust(delta: number, sprintHeld: boolean) {
    const { stats, stats: { onGround } } = this.actor;

    stats.onGround = false;
    stats.usingJetpack = true;
    this.clearFlightPoseHold();

    const { boost, targetVerticalSpeed, verticalAcceleration, fuelPerStep } = this.settings;
    const speedMultiplier = sprintHeld ? (stats.jetpackBoostMultiplier ?? boost.speedMultiplier) : 1;
    const targetSpeed = (stats.jetpack ?? targetVerticalSpeed) * speedMultiplier;

    if (onGround || stats.vy >= targetSpeed) {
      stats.vy = Math.max(targetSpeed, stats.vy + targetSpeed * delta);

    } else {
      // При падении тяга сначала гасит скорость снижения
      const acceleration = (stats.jetpackAcceleration ?? verticalAcceleration) * speedMultiplier - stats.gravity;
      stats.vy = Math.min(targetSpeed, stats.vy + acceleration * delta);
    }

    if (sprintHeld) {
      stats.vx *= speedMultiplier;
    }

    const fuelMultiplier = sprintHeld ? (stats.jetpackBoostFuelMultiplier ?? boost.fuelMultiplier) : 1;
    const fuelCost = (stats.fuelPerTick ?? fuelPerStep) * fuelMultiplier;

    this.actor.updateStats(({ fuel }) => ({ fuel: fuel - fuelCost }));

    return stats.vx === 0 ? ThrustDirection.Vertical : ThrustDirection.Forward;
  }

  stopFlightThrust(now: number): t.FlightThrustStopResult {
    const { stats } = this.actor;

    if (!stats.usingJetpack) {
      return { showFlightEnd: false };
    }

    stats.usingJetpack = false;

    if (stats.onGround) {
      return { showFlightEnd: false };
    }

    // При отпускании тяги поза полёта сохраняется на короткое время
    if (stats.fuel > 0) {
      this.#flightPoseHoldUntil = now + this.settings.flightPoseHoldDuration;
      return { showFlightEnd: false };
    }

    return { showFlightEnd: true };
  }

  updateFlightPoseHold(now: number) {
    if (this.#flightPoseHoldUntil != null && now >= this.#flightPoseHoldUntil) {
      this.clearFlightPoseHold();
    }
  }

  resetFlightWarmup() {
    this.#flightWarmupElapsed = 0;
  }

  clearFlightPoseHold() {
    this.#flightPoseHoldUntil = null;
  }
}
