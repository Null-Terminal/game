import type { CollisionStatus } from "#engine/game-objects/collision-status";
import type { GameObject } from "#engine/game-objects/game-object";

import type {
  GameObjectVisitor,
  GameObjectVisitorFactory,
  GameObjectVisitors,
  VisitorCondition,
  VisitorAnimation
} from "#engine/game-objects/visitors/types";

const factories = new Map<string, GameObjectVisitorFactory>();

export function registerVisitor(name: string, factory: GameObjectVisitorFactory) {
  if (factories.has(name)) {
    throw new Error(`Visitor "${name}" is already registered`);
  }

  factories.set(name, factory);
}

export function resolveVisitors(animation: VisitorAnimation): GameObjectVisitors {
  const settings = animation.animation.params.visitors;

  if (settings == null) {
    return [];
  }

  for (const name of Object.keys(settings)) {
    if (!factories.has(name)) {
      throw new Error(`Unknown visitor "${name}"`);
    }
  }

  const visitors: GameObjectVisitor[] = [];

  for (const [name, factory] of factories) {
    if (!Object.hasOwn(settings, name)) {
      continue;
    }

    const visitor = factory(animation);

    if (visitor != null) {
      visitors.push(visitor);
    }
  }

  return visitors;
}

export function when(condition: VisitorCondition, ...visitors: GameObjectVisitors): GameObjectVisitor {
  return (owner, actor, status, impactSpeed) => {
    if (condition(owner, actor, status, impactSpeed)) {
      runVisitors(visitors, owner, actor, status, impactSpeed);
    }
  };
}

export function runVisitors(
  visitors: GameObjectVisitors,
  owner: GameObject,
  actor: GameObject,
  status: CollisionStatus | undefined,
  impactSpeed: number | undefined
) {
  for (const visit of visitors) {
    visit(owner, actor, status, impactSpeed);
  }
}
