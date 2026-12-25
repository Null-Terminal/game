import type { PersonObject } from "#game/characters/person-object";
import type { FallMovement } from "#game/characters/person-object/motion/moves/fall";
import type { MotionQuestionRegistry } from "#game/characters/person-object/motion/types";

declare module "#game/characters/person-object/motion/types" {
  interface MotionQuestions {
    // Достаточны ли скорость и высота для жёсткой посадки
    isHardFall(): boolean;

    // Персонаж движется вниз
    isDescending(): boolean;

    // Продолжается ли посадка после касания земли
    isLandingActive(): boolean;

    // Продолжается ли вставание после падения плашмя
    isHardLandingActive(): boolean;
  }
}

export function registerFallQuestions(
  registry: MotionQuestionRegistry,
  fall: FallMovement,
  go: Pick<PersonObject, "stats">
) {
  registry.register({
    isHardFall: () => fall.isHardFall(-go.stats.vy),
    isDescending: () => go.stats.vy < 0,
    isLandingActive: () => fall.isLandingActive,
    isHardLandingActive: () => fall.isHardLandingActive
  });
}
