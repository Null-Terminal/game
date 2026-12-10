import type { PhysicsObject } from "#engine/game-objects";

type FlightStats = PhysicsObject["stats"] & {
  usingJetpack: boolean;
  fuel: number;

  // Настройки тяги и расхода топлива для конкретного персонажа
  jetpack?: number;
  jetpackAcceleration?: number;
  fuelPerTick?: number;

  // Индивидуальные множители ускоренного полёта
  jetpackBoostMultiplier?: number;
  jetpackBoostFuelMultiplier?: number;
};

export interface FlightActor {
  readonly stats: FlightStats;
  updateStats(patch: (stats: FlightStats) => Partial<FlightStats>): void;
}

export interface JetpackFlightSettings {
  // Целевая вертикальная скорость и ускорение тяги
  readonly targetVerticalSpeed: number;
  readonly verticalAcceleration: number;

  // Расход топлива за шаг активной тяги
  readonly fuelPerStep: number;

  // Сколько длится подготовка к взлёту с места
  readonly warmupSeconds: number;

  // Сколько миллисекунд держится поза полёта после отпускания кнопки
  readonly flightPoseHoldDuration: number;

  // Во сколько раз растут скорость и расход топлива при ускорении
  readonly boost: {
    readonly speedMultiplier: number;
    readonly fuelMultiplier: number;
  };

  // Вибрация геймпада при включении тяги
  readonly ignitionVibration: {
    // Длительность в миллисекундах
    readonly duration: number;
    readonly strongMagnitude: number;
    readonly weakMagnitude: number;
  };
}

export interface FlightThrustStopResult {
  // Нужно ли сразу показать завершение полёта
  showFlightEnd: boolean;
}
