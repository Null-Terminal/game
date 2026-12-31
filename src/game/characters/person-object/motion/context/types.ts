import type { HorizontalDirection, MotionQuestions, MovementState, ThrustMode } from "#game/characters/person-object/motion/types";
import type { BrakingStep } from "#game/characters/person-object/motion/moves/run/types";

// Контекст, по которому контроллер выбирает движение перед шагом физики
export interface StepContext {
  readonly ask: Readonly<MotionQuestions>;

  now: number;
  delta: number;
  direction: HorizontalDirection;

  prevSpeed: number;
  prevState: MovementState | null;
  prevThrustMode: ThrustMode | null;
  resumedRunAfterSneak: boolean;

  sprintHeld: boolean;
  jumpPressed: boolean;
  hasSupport: boolean;
  wantsFlight: boolean;

  brakingStep: BrakingStep | null;
}

// Результат контакта с опорой и решение о скольжении после шага физики
export interface GroundContactContext {
  hasSupport: boolean;

  // Опора появилась именно на этом шаге
  justLanded: boolean;
  impactSpeed: number | undefined;

  // Скорость и предыдущий прыжок допускают скольжение
  canSlide: boolean;

  // Обработка приземления выбрала скольжение
  slide: boolean;
}
