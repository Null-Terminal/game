import type { PhysicsObject } from "#engine/game-objects";

type FallStats = Pick<PhysicsObject["stats"], "vx"> & {
  hp: number;

  // Безопасная высота для этого персонажа
  fallSafe?: number;

  // Урон за единицу высоты сверх безопасной
  fallDamage?: number;
};

export interface FallActor extends Pick<PhysicsObject, "y"> {
  readonly stats: FallStats;
  updateStats(patch: (stats: FallStats) => Partial<FallStats>): void;
}

export interface FallSettings {
  // С какой высоты можно упасть без урона
  readonly safeHeight: number;

  // Сколько здоровья отнимает каждая единица высоты сверх безопасной
  readonly damagePerUnit: number;

  // Урон от удара головой и минимальная скорость, при которой он наносится
  readonly ceilingImpact: {
    readonly damagePerSpeedUnit: number;
    readonly minDamageSpeed: number;
  };

  // Мягкая посадка срабатывает, когда скорость удара достигает порога
  readonly softLanding: {
    readonly minSpeed: number;
  };

  // Жёсткая посадка учитывает и высоту падения, и скорость удара
  readonly hardLanding: {
    readonly minHeight: number;
    readonly minSpeed: number;
  };
}
