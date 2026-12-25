import { Movement } from "#game/characters/person-object/motion/moves/movement";
import { registerFallCommands } from "#game/characters/person-object/motion/moves/fall/exec";
import { registerFallQuestions } from "#game/characters/person-object/motion/moves/fall/ask";
import { LandingKind } from "#game/characters/person-object/motion/types";

import type { MovementRegistration } from "#game/characters/person-object/motion/types";
import type * as t from "#game/characters/person-object/motion/moves/fall/types";

export { defaultFallSettings } from "#game/characters/person-object/motion/moves/fall/defaults";

export class FallMovement extends Movement<t.FallActor, t.FallSettings> {
  get isLandingActive() {
    return this.#landing != null && this.#landing.remainingSeconds > 0;
  }

  get isHardLandingActive() {
    return this.#landing?.kind === LandingKind.Hard && this.isLandingActive;
  }

  #fallPeakY = 0;
  #hardLandingForced = false;
  #hasTouchedGround = false;
  #landing: t.LandingState | null = null;

  register({ ask, exec, go }: MovementRegistration) {
    registerFallQuestions(ask, this, go);
    registerFallCommands(exec, this);
  }

  reset() {
    this.#fallPeakY = 0;
    this.#hardLandingForced = false;
    this.#hasTouchedGround = false;
    this.clearLandingState();
  }

  // Отсчитывает высоту падения заново, например при включении джетпака
  resetFallPeak() {
    this.#fallPeakY = this.actor.y;
    this.#hardLandingForced = false;
  }

  hitCeiling(impactSpeed: number) {
    const { damagePerSpeedUnit, minDamageSpeed } = this.settings.ceilingImpact;

    if (impactSpeed < minDamageSpeed) {
      return;
    }

    this.#hardLandingForced = true;
    const damage = impactSpeed * damagePerSpeedUnit;
    this.actor.updateStats(({ hp }) => ({ hp: hp - damage }));
  }

  updateFallTracking(hasSupport: boolean) {
    if (!hasSupport) {
      this.#fallPeakY = Math.max(this.#fallPeakY, this.actor.y);
      return;
    }

    this.resetFallPeak();
    this.#hasTouchedGround = true;
  }

  isHardFall(downwardSpeed: number) {
    const { minSpeed, minHeight } = this.settings.hardLanding;
    const fallHeight = this.#fallPeakY - this.actor.y;
    return this.#hardLandingForced || (downwardSpeed >= minSpeed && fallHeight >= minHeight);
  }

  // При первом касании земли после появления персонаж не получает урон
  resolveLanding(impactSpeed: number | undefined, canSlide: boolean) {
    if (this.#hasTouchedGround) {
      this.#applyFallDamage();
    }

    const shouldSlide = this.#startLanding(impactSpeed, canSlide);
    this.updateFallTracking(true);
    return shouldSlide;
  }

  advanceLanding(delta: number) {
    const landing = this.#landing;

    if (landing == null || landing.remainingSeconds <= 0) {
      this.clearLandingState();
      return null;
    }

    landing.remainingSeconds -= delta;

    if (landing.kind === LandingKind.Hard) {
      this.actor.stats.vx = 0;
    }

    return landing.kind;
  }

  clearLandingState() {
    this.#landing = null;
  }

  #startLanding(impactSpeed: number | undefined, canSlide: boolean) {
    const { hardLanding, softLanding } = this.settings;

    if (!this.#hardLandingForced && (impactSpeed == null || impactSpeed < softLanding.minSpeed)) {
      return false;
    }

    if (this.isHardFall(impactSpeed ?? 0)) {
      this.#landing = { kind: LandingKind.Hard, remainingSeconds: hardLanding.durationSeconds };
      return false;
    }

    if (canSlide) {
      return true;
    }

    this.#landing = { kind: LandingKind.Soft, remainingSeconds: softLanding.durationSeconds };
    return false;
  }

  #applyFallDamage() {
    const { actor } = this;

    const safeHeight = actor.stats.fallSafe ?? this.settings.safeHeight;
    const excessHeight = this.#fallPeakY - actor.y - safeHeight;

    if (excessHeight > 0) {
      actor.updateStats(({ hp, fallDamage }) => ({
        hp: hp - excessHeight * (fallDamage ?? this.settings.damagePerUnit)
      }));
    }
  }
}
