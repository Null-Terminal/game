export interface JetpackExhaustSettings {
  // Размер кадра и вертикальная позиция сопла внутри него в пикселях
  readonly frameWidth: number;
  readonly frameHeight: number;
  readonly originY: number;

  // Длительность фазы в миллисекундах и сдвиг задней струи в фазах
  readonly phaseDuration: number;
  readonly rearPhaseOffset: number;
  readonly flamePhases: readonly FlamePhase[];

  // Во сколько раз удлиняется струя на усиленной тяге
  readonly boostedLengthMultiplier: number;
}

export interface FlamePhase {
  // Множитель длины струи и её ширина в пикселях
  readonly lengthMultiplier: number;
  readonly width: number;

  // Цвета сердцевины и края пламени
  readonly core: string;
  readonly edge: string;
}
