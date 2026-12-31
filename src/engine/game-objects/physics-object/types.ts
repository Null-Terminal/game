import type { RenderPayload } from "#engine/game";
import type { CollisionStatus } from "#engine/game-objects/collision-status";

export interface PhysicsMoveResult {
  readonly status: CollisionStatus;
  readonly impactSpeed: number | undefined;
  readonly ceilingImpactSpeed: number;
  readonly gainedSupport: boolean;
  readonly lostSupport: boolean;
}

export interface InitPhysicsOptions {
  beforeMove?: (payload: RenderPayload) => void;
  afterMove?: (result: PhysicsMoveResult) => void;
}
