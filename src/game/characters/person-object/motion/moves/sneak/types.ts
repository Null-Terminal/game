interface SneakStats {
  speed: number;
  vx: number;

  // Множитель для конкретного персонажа
  sneakSpeedMultiplier?: number;
}

export interface SneakActor {
  readonly stats: SneakStats;
}

export interface SneakSettings {
  // Доля скорости обычного бега при подкрадывании
  readonly speedMultiplier: number;
}
