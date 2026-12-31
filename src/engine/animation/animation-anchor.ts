import type { FrameAnchor } from "#lib/animation-definition";

import type { BBoxTuple } from "#engine/rtree";

export class AnimationAnchor {
  readonly offset: FrameAnchor;
  readonly width: number;
  readonly height: number;

  constructor(anchor: FrameAnchor, frameHeight: number, scale: number) {
    // В изображении координаты отсчитываются от верхнего левого угла, в мире — от нижнего левого
    this.offset = {
      x: anchor.x * scale,
      y: (frameHeight - anchor.y) * scale
    };

    this.width = (anchor.width ?? 0) * scale;
    this.height = (anchor.height ?? 0) * scale;
  }

  // Положение левого верхнего угла якоря в мире
  positionFrom(origin: FrameAnchor): FrameAnchor {
    return { x: origin.x + this.offset.x, y: origin.y + this.offset.y };
  }

  originFrom(position: FrameAnchor): FrameAnchor {
    return { x: position.x - this.offset.x, y: position.y - this.offset.y };
  }

  boundsFrom(origin: FrameAnchor): BBoxTuple {
    const left = origin.x + this.offset.x;
    const top = origin.y + this.offset.y;

    return [left, top - this.height, left + this.width, top];
  }
}
