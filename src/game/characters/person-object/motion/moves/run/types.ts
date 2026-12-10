import type { PhysicsObject } from "#engine/game-objects";

type RunStats = PhysicsObject["stats"] & {
  speed: number;
  fuel: number;

  // Индивидуальные параметры спринта
  sprintSpeedMultiplier?: number;
  sprintFuelPerSecond?: number;
};

export interface RunActor extends Pick<PhysicsObject, "effects"> {
  readonly stats: RunStats;
  updateStats(patch: (stats: RunStats) => Partial<RunStats>): void;
}

export interface RunSettings {
  readonly speed: number;

  readonly sprint: {
    readonly speedMultiplier: number;
    readonly fuelPerSecond: number;

    // Сколько длится подготовка к спринту
    readonly warmupSeconds: number;

    // Сколько миллисекунд после отпускания кнопки держится поза спринта
    readonly releaseDelay: number;
  };

  readonly braking: {
    readonly durationSeconds: number;
    readonly fastDurationSeconds: number;

    // Какая доля времени торможения нужна для смены направления на бегу
    readonly runningDurationRatio: number;

    // Насколько плавно скорость убывает в начале скольжения
    readonly landingDecelerationExponent: number;
  };
}

export interface BrakingState {
  // Скорость в начале торможения. Знак задаёт направление.
  startSpeed: number;

  // Было ли движение быстрее обычного бега
  fast: boolean;

  // Прошедшее и полное время торможения в секундах
  elapsed: number;
  duration: number;

  // Началось ли торможение с посадки
  startedOnLanding: boolean;

  // Целевая скорость при торможении перед подкрадыванием
  sneakSpeed: number | null;
}

export interface BrakingStep {
  braking: BrakingState;

  // Исходное направление и совпадает ли с ним текущий ввод
  brakingDirection: number;
  sameDirection: boolean;

  // Можно ли сохранить скорость спринта при скольжении
  keepSprintSpeed: boolean;

  // Длительность торможения для текущих условий в секундах
  duration: number;
}
