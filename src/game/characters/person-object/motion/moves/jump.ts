import { Movement } from "#game/characters/person-object/motion/moves/movement";
import { registerJumpCommands } from "#game/characters/person-object/motion/moves/jump/exec";
import { registerJumpQuestions } from "#game/characters/person-object/motion/moves/jump/ask";

import type { HorizontalDirection, MovementRegistration } from "#game/characters/person-object/motion/types";
import type { JumpActor, JumpAirMotion, JumpSettings } from "#game/characters/person-object/motion/moves/jump/types";

export { defaultJumpSettings } from "#game/characters/person-object/motion/moves/jump/defaults";

export class JumpMovement extends Movement<JumpActor, JumpSettings> {
  get canJump() {
    return this.actor.stats.onGround && this.#jumpBufferRemaining > 0;
  }

  get canAffordBoost() {
    return this.actor.stats.fuel >= this.settings.boost.fuelCost;
  }

  get hasAirMotion() {
    return this.#airMotion != null;
  }

  get thrustActive() {
    return this.#thrustUntil != null;
  }

  get shouldSlideOnLanding() {
    return this.#airMotion != null || this.#jumpedWhileRunning;
  }

  #jumpBufferRemaining = 0;
  #jumpedWhileRunning = false;

  #thrustUntil: number | null = null;
  #airDirection: Exclude<HorizontalDirection, 0> | null = null;
  #turnFlameUntil: number | null = null;
  #boostWindowStartedAt: number | null = null;
  #airMotion: JumpAirMotion | null = null;

  register({ ask, exec, stepContext }: MovementRegistration) {
    registerJumpQuestions(ask, this, stepContext);
    registerJumpCommands(exec, this);
  }

  reset() {
    this.#jumpBufferRemaining = 0;
    this.clearJumpAirState();
  }

  isBoostWindowOpen(now: number) {
    const startedAt = this.#boostWindowStartedAt;

    if (startedAt == null) {
      return false;
    }

    const elapsed = now - startedAt;
    return elapsed <= this.settings.boost.lateBoostWindow;
  }

  isTurnFlameVisible(now: number) {
    return this.#turnFlameUntil != null && now < this.#turnFlameUntil;
  }

  prepareJumpStep(delta: number, jumpPressed: boolean) {
    if (this.actor.stats.onGround) {
      this.clearJumpAirState();
    }

    // Буфер позволяет нажать прыжок чуть раньше приземления
    this.#jumpBufferRemaining = jumpPressed ?
      this.settings.bufferSeconds :
      Math.max(0, this.#jumpBufferRemaining - delta);
  }

  jump(whileRunning: boolean) {
    this.#prepareLaunch();
    this.#jumpedWhileRunning = whileRunning;

    const { stats } = this.actor;
    stats.vy += stats.jump;
    stats.onGround = false;
  }

  jumpFromSprint(prevSpeed: number) {
    this.#prepareLaunch();

    const { launchSpeed, gravityMultiplier } = this.settings.sprint;
    this.#airMotion = { speed: prevSpeed, gravityMultiplier };

    const { stats } = this.actor;
    stats.vy = launchSpeed;
    stats.onGround = false;
  }

  boostJump(now: number, prevSpeed: number) {
    this.#prepareLaunch();
    this.#boost(now, prevSpeed, 0);
    this.actor.stats.onGround = false;
  }

  openBoostWindow(now: number) {
    this.#boostWindowStartedAt = now;
  }

  boostAfterJump(now: number, prevSpeed: number) {
    if (this.#boostWindowStartedAt != null) {
      this.#boost(now, this.#airMotion?.speed ?? prevSpeed, now - this.#boostWindowStartedAt);
    }
  }

  applyAirMotion(delta: number, direction: HorizontalDirection) {
    if (this.#airMotion == null) {
      return;
    }

    const { stats, effects } = this.actor;

    if (direction !== 0) {
      this.#airMotion.speed = Math.abs(this.#airMotion.speed) * direction;
    }

    stats.vx = this.#airMotion.speed;
    effects.flipX = stats.vx < 0;
    stats.vy += stats.gravity * (this.#airMotion.gravityMultiplier - 1) * delta;
  }

  trackAirTurns() {
    this.#airDirection = this.actor.effects.flipX ? -1 : 1;
  }

  updateAirTurn(direction: HorizontalDirection, now: number) {
    if (this.#airDirection == null || direction === 0 || direction === this.#airDirection) {
      return false;
    }

    this.#airDirection = direction;
    this.#turnFlameUntil = now + this.settings.turnFlameDuration;

    return true;
  }

  updateThrust(now: number) {
    if (this.#thrustUntil != null && now >= this.#thrustUntil) {
      this.#thrustUntil = null;
    }
  }

  clearJumpAirState() {
    this.#jumpedWhileRunning = false;
    this.#thrustUntil = null;
    this.#airDirection = null;
    this.#turnFlameUntil = null;
    this.#boostWindowStartedAt = null;
    this.#airMotion = null;
  }

  #prepareLaunch() {
    this.#jumpBufferRemaining = 0;
    this.#jumpedWhileRunning = false;
    this.trackAirTurns();
    this.actor.stats.usingJetpack = false;
  }

  #boost(now: number, prevSpeed: number, elapsed: number) {
    const { actor, actor: { stats }, settings: { boost } } = this;

    const direction = actor.effects.flipX ? -1 : 1;
    const speed = Math.max(stats.speed * boost.minSpeedMultiplier, Math.abs(prevSpeed));

    this.#airMotion = {
      speed: direction * speed,
      gravityMultiplier: boost.gravityMultiplier
    };

    // При позднем включении тяги учитываем время, уже проведённое в воздухе
    const adjustedLaunchSpeed = boost.launchSpeed + stats.gravity * boost.gravityMultiplier * elapsed / 1000;
    stats.vy = Math.max(stats.vy, adjustedLaunchSpeed);

    this.#boostWindowStartedAt = null;
    this.#thrustUntil = now + boost.thrustDuration;

    actor.updateStats(({ fuel }) => ({ fuel: fuel - boost.fuelCost }));
  }
}
