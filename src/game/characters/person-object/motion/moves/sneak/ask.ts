import type { PersonObject } from "#game/characters/person-object";
import type { MotionQuestionRegistry } from "#game/characters/person-object/motion/types";
import type { SneakMovement } from "#game/characters/person-object/motion/moves/sneak";

declare module "#game/characters/person-object/motion/types" {
  interface MotionQuestions {
    // Запрошено ли подкрадывание во время движения
    canSneak(): boolean;

    // Целевая скорость подкрадывания
    sneakSpeed(): number;
  }
}

export function registerSneakQuestions(
  registry: MotionQuestionRegistry,
  sneak: SneakMovement,
  go: Pick<PersonObject, "actions">
) {
  registry.register({
    canSneak: () => sneak.canSneak(go.actions.has("sneak")),
    sneakSpeed: () => sneak.speed
  });
}
