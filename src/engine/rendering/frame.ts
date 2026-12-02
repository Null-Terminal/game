export abstract class RenderFrame {
  readonly width: number;
  readonly height: number;

  protected get bitmap(): ImageBitmap | null {
    return this.#bitmap;
  }

  #bitmap: ImageBitmap | null = null;

  protected constructor(width: number, height: number) {
    this.width = Math.trunc(width);
    this.height = Math.trunc(height);
  }

  abstract bake(): OffscreenCanvas;

  getBitmap(): ImageBitmap {
    return this.#bitmap ??= this.bake().transferToImageBitmap();
  }

  close() {
    this.#bitmap?.close();
    this.#bitmap = null;
  }
}

export class ProceduralFrame extends RenderFrame {
  readonly #draw: (ctx: OffscreenCanvasRenderingContext2D) => void;

  constructor(width: number, height: number, draw: (ctx: OffscreenCanvasRenderingContext2D) => void) {
    super(width, height);
    this.#draw = draw;
  }

  override bake(): OffscreenCanvas {
    const canvas = new OffscreenCanvas(this.width, this.height);
    this.#draw(canvas.getContext("2d")!);
    return canvas;
  }
}
