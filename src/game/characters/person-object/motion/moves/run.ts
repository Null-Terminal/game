import { Movement } from "#game/characters/person-object/motion/moves/movement";
import { registerRunCommands } from "#game/characters/person-object/motion/moves/run/exec";
import { registerRunQuestions } from "#game/characters/person-object/motion/moves/run/ask";
import { BrakingKind } from "#game/characters/person-object/motion/types";

import type { HorizontalDirection, MovementRegistration } from "#game/characters/person-object/motion/types";
import type * as t from "#game/characters/person-object/motion/moves/run/types";

export { defaultRunSettings } from "#game/characters/person-object/motion/moves/run/defaults";

export class RunMovement extends Movement<t.RunActor, t.RunSettings> {
  get sprintReady() {
    return this.#sprintWarmupElapsed >= this.settings.sprint.warmupSeconds;
  }

  get hasSprintAirSpeed() {
    return this.#sprintAirSpeed != null;
  }

  #sprintWarmupElapsed = 0;
  #sprintReleaseDeadline: number | null = null;
  #sprintAirSpeed: number | null = null;
  #braking: t.BrakingState | null = null;

  register({ ask, exec, stepContext }: MovementRegistration) {
    registerRunQuestions(ask, this, stepContext);
    registerRunCommands(exec, this);
  }

  reset() {
    this.clearGroundState();
    this.clearSprintAirSpeed();
  }

  applyMoveDirection(direction: HorizontalDirection) {
    const { stats, effects } = this.actor;
    stats.vx = stats.speed * direction;

    if (direction !== 0) {
      effects.flipX = direction < 0;
    }
  }

  canSprint(sprintHeld: boolean) {
    const { vx, fuel } = this.actor.stats;
    return vx !== 0 && sprintHeld && fuel > 0;
  }

  canKeepSprint(now: number) {
    const { vx, fuel } = this.actor.stats;
    const holdUntil = this.#sprintReleaseDeadline ?? now + this.settings.sprint.releaseDelay;
    return vx !== 0 && fuel > 0 && now < holdUntil;
  }

  warmUpSprint(delta: number) {
    this.#beginSprintStep();
    this.#sprintWarmupElapsed += delta;
  }

  sprint(delta: number) {
    this.#beginSprintStep();
    this.#applySprintBoost(delta);
  }

  startSprintReleaseDelay(now: number) {
    this.#sprintReleaseDeadline ??= now + this.settings.sprint.releaseDelay;
  }

  prepareBrakingStep(prevSpeed: number, sprintHeld: boolean, sneakSpeed: number | null): t.BrakingStep | null {
    const { stats } = this.actor;

    const direction = Math.sign(stats.vx);
    const changedDirection = direction !== Math.sign(prevSpeed);
    const slowingToSneak = !changedDirection && sneakSpeed != null && Math.abs(prevSpeed) > sneakSpeed;

    if (this.#braking == null && Math.abs(prevSpeed) >= stats.speed && (changedDirection || slowingToSneak)) {
      this.#startBraking(prevSpeed, false, slowingToSneak ? sneakSpeed : null);
    }

    const braking = this.#braking;

    if (braking == null) {
      return null;
    }

    const brakingDirection = Math.sign(braking.startSpeed);
    const sameDirection = direction === brakingDirection;
    const continuesToSneak = sameDirection && braking.sneakSpeed != null && sneakSpeed != null;

    const keepSprintSpeed = braking.startedOnLanding &&
      sameDirection &&
      Math.abs(braking.startSpeed) > stats.speed &&
      sprintHeld && stats.fuel > 0;

    const duration = braking.duration * (braking.startedOnLanding ? 1 : this.settings.braking.runningDurationRatio);

    const brakingFinished = braking.elapsed >= braking.duration;
    const resumesSameDirection = !braking.startedOnLanding && sameDirection && !continuesToSneak;
    const canFollowDirectionInput = direction !== 0 && braking.elapsed >= duration;

    if (brakingFinished || resumesSameDirection || canFollowDirectionInput) {
      this.#braking = null;

      if (keepSprintSpeed) {
        this.#sprintWarmupElapsed = this.settings.sprint.warmupSeconds;
      }

      return null;
    }

    return { braking, brakingDirection, sameDirection, keepSprintSpeed, duration };
  }

  applyBrakingStep(delta: number, step: t.BrakingStep) {
    const { braking, brakingDirection, sameDirection, keepSprintSpeed, duration } = step;

    const { stats, effects } = this.actor;
    const { landingDecelerationExponent } = this.settings.braking;

    braking.elapsed += delta;
    const progress = Math.min(1, braking.elapsed / duration);

    // После приземления скольжение может перейти в бег или спринт
    if (braking.startedOnLanding) {
      const startSpeed = Math.abs(braking.startSpeed);
      const targetSpeed = sameDirection ? Math.min(startSpeed, stats.speed) : 0;
      const endSpeed = keepSprintSpeed ? startSpeed : targetSpeed;
      stats.vx = brakingDirection * (startSpeed + (endSpeed - startSpeed) * progress ** landingDecelerationExponent);

    } else {
      const targetSpeed = sameDirection ? braking.sneakSpeed ?? 0 : 0;
      stats.vx = braking.startSpeed * (1 - progress) + brakingDirection * targetSpeed * progress;
    }

    effects.flipX = brakingDirection < 0;
    this.resetSprint();

    return braking.fast ? BrakingKind.Fast : BrakingKind.Normal;
  }

  // Переносит скорость спринта с платформы в воздух
  accelerateOffEdge(prevSpeed: number, delta: number) {
    const { stats } = this.actor;
    const sameDirection = stats.vx !== 0 && Math.sign(stats.vx) === Math.sign(prevSpeed);

    if (stats.fuel <= 0 || !sameDirection) {
      return false;
    }

    this.#applySprintBoost(delta);
    this.#sprintAirSpeed = stats.vx;

    return true;
  }

  saveSprintAirSpeed(prevSpeed: number) {
    if (Math.abs(prevSpeed) > this.actor.stats.speed) {
      this.#sprintAirSpeed ??= prevSpeed;
    }
  }

  applySprintAirSpeed() {
    if (this.#sprintAirSpeed != null) {
      const { stats, effects } = this.actor;
      stats.vx = this.#sprintAirSpeed;
      effects.flipX = stats.vx < 0;
    }
  }

  startLandingSlide() {
    this.#startBraking(this.actor.stats.vx, true);
  }

  // Сброс состояния при смене режима движения
  resetSprintWarmup() {
    this.#sprintWarmupElapsed = 0;
  }

  resetSprint() {
    this.resetSprintWarmup();
    this.#sprintReleaseDeadline = null;
  }

  clearGroundState() {
    this.resetSprint();
    this.#braking = null;
  }

  clearSprintAirSpeed() {
    this.#sprintAirSpeed = null;
  }

  #beginSprintStep() {
    this.#sprintReleaseDeadline = null;

    const { stats } = this.actor;
    stats.vy = Math.max(0, stats.vy);
  }

  #applySprintBoost(delta: number) {
    const { stats } = this.actor;
    const { speedMultiplier, fuelPerSecond } = this.settings.sprint;

    stats.vx *= stats.sprintSpeedMultiplier ?? speedMultiplier;

    const fuelCost = (stats.sprintFuelPerSecond ?? fuelPerSecond) * delta;
    this.actor.updateStats(({ fuel }) => ({ fuel: fuel - fuelCost }));
  }

  #startBraking(startSpeed: number, startedOnLanding: boolean, sneakSpeed: number | null = null) {
    const fast = Math.abs(startSpeed) > this.actor.stats.speed;
    const { durationSeconds, fastDurationSeconds } = this.settings.braking;

    this.#braking = {
      startSpeed,
      fast,
      elapsed: 0,
      duration: fast ? fastDurationSeconds : durationSeconds,
      startedOnLanding,
      sneakSpeed
    };
  }
}
