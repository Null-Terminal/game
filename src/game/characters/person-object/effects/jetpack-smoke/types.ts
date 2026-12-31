import type { ThrustDirection } from "#game/characters/person-object/motion/types";

export interface JetpackSmokeSettings {
  // Размер кадра и вертикальная позиция источника дыма в пикселях
  readonly frameWidth: number;
  readonly frameHeight: number;
  readonly originY: number;

  // Длительность кадра в миллисекундах и число кадров в выбросе
  readonly frameDuration: number;
  readonly frameCount: number;

  // Угол выброса в радианах для каждого направления тяги
  readonly angleByDirection: Readonly<Record<ThrustDirection, number>>;

  // Облака, из которых состоит выброс дыма
  readonly puffs: readonly SmokePuff[];

  // Точки цветового перехода от центра облака к краю
  readonly gradientStops: readonly SmokeGradientStop[];
}

export interface SmokeGradientStop {
  // Позиция в градиенте от 0 до 1
  readonly offset: number;
  readonly color: string;
}

export interface SmokePuff {
  // Смещение по X, стартовая позиция и путь по Y в пикселях
  readonly spreadX: number;
  readonly startY: number;
  readonly travelY: number;

  // Базовый радиус облака в пикселях
  readonly radius: number;

  // Задержка появления облака как доля длительности выброса
  readonly startDelay: number;
}
