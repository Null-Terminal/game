import type { JumpMovement } from "#game/characters/person-object/motion/moves/jump";
import type { StepContext } from "#game/characters/person-object/motion/context";
import type { MotionQuestionRegistry } from "#game/characters/person-object/motion/types";

declare module "#game/characters/person-object/motion/types" {
  interface MotionQuestions {
    // Есть опора и нажатие в буфере
    canJump(): boolean;

    // Запас топлива для тяги и окно её включения после старта
    canAffordJumpBoost(): boolean;
    jumpBoostWindowOpen(): boolean;

    // Состояние скорости и тяги в воздухе
    hasJumpAirMotion(): boolean;
    isJumpThrustActive(): boolean;
    isAirTurnFlameVisible(): boolean;

    // Допускает ли этот прыжок скольжение при посадке
    shouldSlideOnLanding(): boolean;
  }
}

export function registerJumpQuestions(
  registry: MotionQuestionRegistry,
  jump: JumpMovement,
  stepContext: Pick<StepContext, "now">
) {
  registry.register({
    canJump: () => jump.canJump,

    canAffordJumpBoost: () => jump.canAffordBoost,
    jumpBoostWindowOpen: () => jump.isBoostWindowOpen(stepContext.now),

    hasJumpAirMotion: () => jump.hasAirMotion,
    isJumpThrustActive: () => jump.thrustActive,
    isAirTurnFlameVisible: () => jump.isTurnFlameVisible(stepContext.now),

    shouldSlideOnLanding: () => jump.shouldSlideOnLanding
  });
}
