import type { PhysicsObject } from "#engine/game-objects";

type JumpStats = PhysicsObject["stats"] & {
  speed: number;

  // Прибавка к скорости вверх при обычном прыжке
  jump: number;

  fuel: number;
  usingJetpack: boolean;
};

export interface JumpActor extends Pick<PhysicsObject, "effects"> {
  readonly stats: JumpStats;
  updateStats(patch: (stats: JumpStats) => Partial<JumpStats>): void;
}

export interface JumpSettings {
  // Сколько секунд действует нажатие кнопки прыжка.
  // Если персонаж успеет приземлиться за это время, он сразу прыгнет.
  readonly bufferSeconds: number;

  // Сколько миллисекунд видно пламя при развороте в воздухе
  readonly turnFlameDuration: number;

  // Прыжок с сохранением скорости спринта
  readonly sprint: SprintJumpSettings;

  // Прыжок с короткой тягой джетпака
  readonly boost: BoostJumpSettings;
}

interface SprintJumpSettings {
  // Начальная скорость прыжка
  readonly launchSpeed: number;

  // Во сколько раз меняется гравитация во время прыжка
  readonly gravityMultiplier: number;
}

interface BoostJumpSettings extends SprintJumpSettings {
  // Множитель скорости бега, который задаёт минимум для прыжка с тягой
  readonly minSpeedMultiplier: number;

  // Сколько миллисекунд работает тяга
  readonly thrustDuration: number;

  // Сколько топлива уходит на одно включение
  readonly fuelCost: number;

  // Сколько миллисекунд после начала прыжка ещё можно включить тягу
  readonly lateBoostWindow: number;
}

export interface JumpAirMotion {
  // Горизонтальная скорость, которую персонаж сохраняет в воздухе
  speed: number;
  gravityMultiplier: number;
}
