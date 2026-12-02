import { Destroyable } from "#lib/destroyable";

import type { RenderFrame } from "#engine/rendering/frame";
import type { FrameDrawingContext, RenderStrategy } from "#engine/rendering/types";

export class Canvas2DStrategy extends Destroyable implements RenderStrategy {
  readonly context: CanvasRenderingContext2D & FrameDrawingContext;

  constructor(canvas: HTMLCanvasElement) {
    super();

    const context = canvas.getContext("2d");

    if (context == null) {
      throw new Error("Canvas2D is unavailable");
    }

    this.context = Object.assign(context, { drawFrame });
  }
}

function drawFrame(
  this: CanvasRenderingContext2D,
  frame: RenderFrame, x: number, y: number, width?: number, height?: number,
  destinationX?: number, destinationY?: number, destinationWidth?: number, destinationHeight?: number
) {
  const image = frame.getBitmap();

  if (destinationX != null) {
    this.drawImage(image, x, y, width!, height!, destinationX, destinationY!, destinationWidth!, destinationHeight!);

  } else if (width != null && height != null) {
    this.drawImage(image, x, y, width, height);

  } else {
    this.drawImage(image, x, y);
  }
}
