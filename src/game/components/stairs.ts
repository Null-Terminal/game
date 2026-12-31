import { clip, moveTo } from "#engine/animation/decorators";

import type { BBoxTuple } from "#engine/rtree";

import { createArenaPassage } from "#game/components/arena-passage";
import { stairAscent, stairDescent } from "#game/sprites/character/door";

import type { ArenaPassage, ArenaPassageOptions } from "#game/components/arena-passage";

interface StairsOptions extends ArenaPassageOptions {
  // Время смещения к центру прохода в миллисекундах
  alignmentDuration?: number;
}

interface StairDescentOptions extends StairsOptions {
  // Высота края проёма в мировых координатах, ниже которого скрывается персонаж
  edgeY: number;
}

export function createStairAscent(bbox: BBoxTuple, opts: StairsOptions): ArenaPassage {
  const duration = opts.alignmentDuration ?? 260;

  return createArenaPassage(bbox, opts, (x) => moveTo(stairAscent, { x, duration }));
}

export function createStairDescent(bbox: BBoxTuple, opts: StairDescentOptions): ArenaPassage {
  const duration = opts.alignmentDuration ?? 420;

  return createArenaPassage(bbox, opts, (x) => {
    return clip(moveTo(stairDescent, { x, duration }), { bottom: opts.edgeY });
  });
}
