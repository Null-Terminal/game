import { scatter } from "#engine/animation/decorators";
import { scrollTexture } from "#engine/animation/procedural";
import { World } from "#engine/game";
import { BackgroundObject, ColliderObject, InteractObject } from "#engine/game-objects";

import type { WorldObjects } from "#engine/game";

import { sewerConfig } from "#game/levels/demo/arenas/sewer/config";
import { sewerShaft } from "#game/levels/demo/arenas/sewer/visuals";
import { asphalt } from "#game/sprites/terrain/asphalt";

import type * as NewYear from "#game/sprites/terrain/new-year";

export async function createTunnel(): Promise<WorldObjects> {
  const [
    { sewerPipe },
    { soil },
    { verticalPipe },
    { sludge, sludgeBubbles },
    { drainGrate },
    decorations
  ] = await Promise.all([
    import("#game/sprites/terrain/sewer-pipe"),
    import("#game/sprites/terrain/soil"),
    import("#game/sprites/terrain/vertical-pipe"),
    import("#game/sprites/terrain/sludge"),
    import("#game/sprites/terrain/drain-grate"),
    import("#game/sprites/terrain/new-year")
  ]);

  const { hatch, soil: soilBounds, tunnel, water } = sewerConfig;
  const { left, right, walkwayY, floorY } = tunnel;

  const origin = sewerPipe.anchor("walkway").originFrom({ x: left, y: walkwayY });
  const pipeBottomY = origin.y;
  const pipeTopY = pipeBottomY + sewerPipe.maxHeight;

  const liquidTopY = sewerPipe.anchor("channelTop").positionFrom(origin).y;
  const liquidBottomY = sewerPipe.anchor("channelBottom").positionFrom(origin).y;

  const leftWall = left + drainGrate.maxWidth;
  const rightWall = right - drainGrate.maxWidth;

  const flow = scrollTexture(sludge, { speed: water.speed, scale: water.tileScale });
  const channel = scatter(flow, sludgeBubbles, { ...water.bubbles, speed: water.speed });

  const scenery = World.of([
    [BackgroundObject, {
      name: "Разрез грунта",
      show: soil,
      bbox: [-Infinity, soilBounds.bottomY, Infinity, soilBounds.topY],
      stretch: "wh",
      effects: { opacity: soilBounds.opacity }
    }],

    [BackgroundObject, {
      name: "Канализационная труба",
      show: sewerPipe,
      bbox: [left, pipeBottomY, right, pipeTopY],
      stretch: "w"
    }],

    [BackgroundObject, {
      name: "Шахта спуска",
      bbox: [hatch.left, floorY, hatch.right, hatch.surfaceY],
      show: sewerShaft(verticalPipe)
    }],

    [BackgroundObject, {
      name: "Зелёный сток под настилом",
      show: channel,
      bbox: [left, liquidBottomY, right, liquidTopY]
    }],

    [BackgroundObject, {
      name: "Левая стенка со сливной решёткой",
      show: drainGrate,
      bbox: [left, pipeBottomY, leftWall, pipeTopY]
    }],

    [BackgroundObject, {
      name: "Правая стенка со сливной решёткой",
      show: drainGrate,
      bbox: [rightWall, pipeBottomY, right, pipeTopY],
      effects: { flipX: true }
    }]
  ]);

  return [
    ...scenery,
    ...createDecorations(decorations, rightWall),
    ...createWalls(leftWall, rightWall)
  ];
}

function createDecorations({ newYearTree, newYearGreeting }: typeof NewYear, rightWall: number) {
  const { treeInset, greetingOffsetX, greetingOffsetY, greetingOpacity } = sewerConfig.decorations;
  const { floorY, walkwayY } = sewerConfig.tunnel;

  const treeX = rightWall - newYearTree.maxWidth - treeInset;
  const greetingX = treeX - newYearGreeting.maxWidth + greetingOffsetX;
  const greetingY = walkwayY + greetingOffsetY;

  return World.of([
    [BackgroundObject, {
      name: "С Новым 2027 годом!",
      show: newYearGreeting,
      bbox: [greetingX, greetingY, greetingX + newYearGreeting.maxWidth, greetingY + newYearGreeting.maxHeight],
      effects: { opacity: greetingOpacity }
    }],

    [InteractObject, {
      name: "Новогодняя ёлка",
      show: newYearTree,
      x: treeX,
      y: floorY
    }]
  ]);
}

function createWalls(leftWall: number, rightWall: number) {
  const { tunnel, hatch, shaft } = sewerConfig;
  const { floorY, ceilingY, floorThickness, ceilingThickness, wallPadding } = tunnel;

  const left = tunnel.left - wallPadding;
  const right = tunnel.right + wallPadding;
  const top = ceilingY + ceilingThickness;

  return World.of([
    [ColliderObject, {
      name: "Пол канализации",
      bbox: [left, floorY - floorThickness, right, floorY],
      visitors: asphalt.visitors
    }],

    [ColliderObject, { bbox: [left, floorY, leftWall, top] }],
    [ColliderObject, { bbox: [rightWall, floorY, right, top] }],

    [ColliderObject, { bbox: [left, ceilingY, hatch.left, top] }],
    [ColliderObject, { bbox: [hatch.right, ceilingY, right, top] }],

    [ColliderObject, { bbox: [hatch.left - shaft.wallThickness, ceilingY, hatch.left, hatch.surfaceY] }],
    [ColliderObject, { bbox: [hatch.right, ceilingY, hatch.right + shaft.wallThickness, hatch.surfaceY] }]
  ]);
}
