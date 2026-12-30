export interface Ladder {
  readonly centerX: number;
  readonly bottomY: number;
  readonly topY: number;
}

export interface LadderSettings {
  // Скорость подъёма и спуска в пикселях в секунду
  readonly climbSpeed: number;

  // Начальная вертикальная скорость прыжка с лестницы в пикселях в секунду
  readonly jumpOffSpeed: number;
}
