import type { LoadedAnimation } from "#engine/animation/loaded-animation";

import type { GameObject } from "#engine/game-objects/game-object";
import type { CollisionStatus } from "#engine/game-objects/collision-status";

export type GameObjectVisitor = (
  owner: GameObject,
  actor: GameObject,
  status: CollisionStatus | undefined,
  impactSpeed: number | undefined
) => void;

export type GameObjectVisitors = readonly GameObjectVisitor[];

export type VisitorCondition = (...args: Parameters<GameObjectVisitor>) => boolean;

export type VisitorAnimation = Omit<LoadedAnimation, "visitors" | "hooks">;

export type GameObjectVisitorFactory = (animation: VisitorAnimation) => GameObjectVisitor | null;
