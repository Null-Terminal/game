import type { SpriteRegion } from "#lib/animation-definition";

import { AnimationFrame } from "#engine/animation/frame/frame";

import type { SpriteFrame } from "#engine/animation/frame/sprite";

export class PatternFrame extends AnimationFrame {
  readonly #sprite: SpriteFrame;
  readonly #region: Readonly<SpriteRegion> | undefined;
  readonly #cellWidth: number;
  readonly #cellHeight: number;

  constructor(
    sprite: SpriteFrame,
    width: number,
    height: number,
    alignToCell: boolean,
    region?: Readonly<SpriteRegion>
  ) {
    const cellWidth = getCellSize(region?.width, sprite.region.width, sprite.width);
    const cellHeight = getCellSize(region?.height, sprite.region.height, sprite.height);

    if (alignToCell) {
      width = Math.max(cellWidth, Math.floor(width / cellWidth) * cellWidth);
      height = Math.max(cellHeight, Math.floor(height / cellHeight) * cellHeight);
    }

    super(width, height);

    this.#sprite = sprite;
    this.#region = region;
    this.#cellWidth = cellWidth;
    this.#cellHeight = cellHeight;
  }

  override bake(): OffscreenCanvas {
    const canvas = new OffscreenCanvas(this.width, this.height);
    const ctx = canvas.getContext("2d")!;

    const sprite = this.#sprite;
    const region = this.#region;
    const image = sprite.getPatternSource();

    let source = image;

    if (region != null) {
      const fragment = new OffscreenCanvas(this.#cellWidth, this.#cellHeight);
      const fragmentCtx = fragment.getContext("2d")!;

      fragmentCtx.drawImage(
        image,
        region.x * sprite.width / sprite.region.width,
        region.y * sprite.height / sprite.region.height,
        region.width * sprite.width / sprite.region.width,
        region.height * sprite.height / sprite.region.height,
        0, 0, this.#cellWidth, this.#cellHeight
      );

      source = fragment;
    }

    ctx.fillStyle = ctx.createPattern(source, "repeat")!;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    return canvas;
  }
}

function getCellSize(regionSize: number | undefined, frameSize: number, imageSize: number): number {
  return regionSize == null ? imageSize : Math.max(1, Math.round(regionSize * imageSize / frameSize));
}
