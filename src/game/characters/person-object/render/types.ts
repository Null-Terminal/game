import type { ThrustDirection } from "#game/characters/person-object/motion/types";

export interface SmokeBurst {
  startedAt: number;

  // Точка выброса в координатах мира
  worldX: number;
  worldY: number;

  scale: number;
  flipX: boolean;
  direction: ThrustDirection;
  ignition: boolean;
}
