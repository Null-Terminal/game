export type MotionLineMode = "fall" | "sprint" | "hover" | "flight";

export interface MotionLineSettings {
  // Высота кадра эффекта в пикселях
  readonly frameHeight: number;

  // Число фаз в цикле и сдвиг между соседними полосами в фазах
  readonly phaseCount: number;
  readonly lanePhaseOffset: number;

  // Скорости появления и максимальной заметности эффекта
  readonly minSpeed: number;
  readonly fullOpacitySpeed: number;

  // Цвет и размеры штрихов. Длины идут в порядке позиций полос.
  readonly lineColor: string;
  readonly lineWidth: number;
  readonly lineLengths: readonly number[];

  // Пиковая непрозрачность чередующихся полос
  readonly strongLineOpacity: number;
  readonly faintLineOpacity: number;
}

export type MotionLineProfiles = Readonly<Record<MotionLineMode, MotionLineProfile>>;

export interface MotionLineProfile {
  // Ширина кадра в пикселях и длительность фазы в миллисекундах
  readonly frameWidth: number;
  readonly phaseDuration: number;

  // Позиции полос по X, а при спринте по Y
  readonly lanePositions: readonly number[];

  // Наклон полос при полёте
  readonly tilt: number;

  // Горизонтальный отступ следа и отражение вместе с персонажем
  readonly trailOffset: number;
  readonly mirrorWithCharacter: boolean;
}
