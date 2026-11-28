import type { CollisionStatus } from "#engine/game-objects/collision-status";

export type MoveEffect = (status: CollisionStatus, impactSpeed?: number) => void;
