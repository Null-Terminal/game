import type { AlignmentX, AlignmentY } from "#engine/game-objects/game-object/render/types";

export function alignmentOffset(alignment: AlignmentX | AlignmentY, size: number): number {
  if (alignment === "center") {
    return size / 2;
  }

  return alignment === "right" || alignment === "top" ? size : 0;
}
