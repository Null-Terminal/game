import { command } from "#engine/motion";

import { Movement } from "#game/characters/person-object/motion/moves/movement";
import { MovementPose } from "#game/characters/person-object/motion/types";

import type { PersonObject } from "#game/characters/person-object";
import type { StepContext } from "#game/characters/person-object/motion/context";
import type { Ladder, LadderSettings } from "#game/characters/person-object/motion/moves/ladder/types";
import type { BeforeCommand, MovementRegistration } from "#game/characters/person-object/motion/types";

export { defaultLadderSettings } from "#game/characters/person-object/motion/moves/ladder/defaults";
export type { Ladder, LadderSettings } from "#game/characters/person-object/motion/moves/ladder/types";

declare module "#game/characters/person-object/motion/types" {
  interface MotionQuestions {
    isOnLadder(): boolean;
  }

  interface MotionExec {
    prepareLadderStep: BeforeCommand;
    moveOnLadder: BeforeCommand<MovementPose | null>;
  }
}

const BOTTOM_TOLERANCE = 0.01;

export class LadderMovement extends Movement<PersonObject, LadderSettings> {
  #nearbyLadder: Ladder | null = null;
  #ladder: Ladder | null = null;
  #turn: MovementPose.TurningToLadder | MovementPose.TurningFromLadder | null = null;

  register({ ask, exec }: MovementRegistration) {
    ask.register({ isOnLadder: () => this.#ladder != null });

    exec.register({
      prepareLadderStep: command(() => this.#prepareStep()),
      moveOnLadder: command((frame) => this.#move(frame))
    });
  }

  offer(ladder: Ladder) {
    this.#nearbyLadder = ladder;
  }

  grab(ladder: Ladder) {
    const { actor } = this;

    if (this.#ladder != null || !actor.motion.solid) {
      return;
    }

    const fromGround = actor.stats.onGround && actor.y < ladder.topY;
    const y = Math.max(ladder.bottomY, Math.min(actor.y, ladder.topY));

    actor.teleport(ladder.centerX - actor.width / 2, y);
    actor.motion.toKinematic();

    this.#ladder = ladder;
    this.#turn = fromGround ? MovementPose.TurningToLadder : null;
  }

  reset() {
    this.#nearbyLadder = null;

    if (this.#ladder == null) {
      return;
    }

    this.#ladder = null;
    this.#turn = null;

    const { input, motion } = this.actor;

    input.consumeHeld("jetpack");
    input.consumeHeld("sneak");
    motion.toSolid();
  }

  #prepareStep() {
    const ladder = this.#nearbyLadder;

    if (ladder == null) {
      return;
    }

    // Если контакт сохранится, визитор снова предложит лестницу после движения
    this.#nearbyLadder = null;

    const { actor } = this;

    if (actor.stats.onGround && actor.input.consumePress("jetpack")) {
      this.grab(ladder);
    }
  }

  #move({ delta, jumpPressed, ask }: StepContext): MovementPose | null {
    const ladder = this.#ladder;

    if (ladder == null) {
      return null;
    }

    const { actor, settings } = this;
    const usePressed = actor.consumeUse();
    const atBottom = actor.y <= ladder.bottomY + BOTTOM_TOLERANCE;

    if (jumpPressed || (usePressed && !atBottom)) {
      this.reset();
      actor.stats.vy = jumpPressed ? settings.jumpOffSpeed : 0;

      return null;
    }

    if (this.#turn != null) {
      if (!ask.poseFinished(this.#turn)) {
        actor.stats.vy = -actor.stats.gravity * delta;
        return this.#turn;
      }

      if (this.#turn === MovementPose.TurningFromLadder) {
        actor.teleport(actor.x, ladder.bottomY);
        return MovementPose.Idle;
      }

      this.#turn = null;
    }

    // Вне лестницы эти же действия управляют джетпаком и подкрадыванием
    const { actions } = actor;
    const direction = usePressed ? -1 : Number(actions.has("jetpack")) - Number(actions.has("sneak"));

    const nextY = actor.y + direction * settings.climbSpeed * delta;
    const targetY = Math.max(ladder.bottomY, Math.min(nextY, ladder.topY));
    const distance = targetY - actor.y;

    // Физический шаг добавит гравитацию после команды движения
    actor.stats.vy = delta > 0 ? distance / delta - actor.stats.gravity * delta : 0;

    if (direction < 0 && targetY === ladder.bottomY) {
      this.#turn = MovementPose.TurningFromLadder;
      return this.#turn;
    }

    return distance === 0 ? MovementPose.LadderIdle : MovementPose.Climbing;
  }
}
