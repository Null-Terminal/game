import { WorkerClient, WorkerPool } from "#lib/worker-pool";

import { WebGLCanvasContext } from "#engine/rendering/webgl/context";
import { loadSprite } from "#engine/animation/load-sprite";
import { SpriteFrame } from "#engine/animation/frame";

export async function loadSpritePixels(removeBackground = true) {
  const source = new OffscreenCanvas(2, 1);
  const sourceContext = source.getContext("2d")!;

  sourceContext.fillStyle = "#FF0000";
  sourceContext.fillRect(0, 0, 1, 1);
  sourceContext.fillStyle = "#00FF00";
  sourceContext.fillRect(1, 0, 1, 1);

  const blob = await source.convertToBlob({ type: "image/png" });
  const url = URL.createObjectURL(blob);

  try {
    const image = await loadSprite(url, removeBackground ? { removeBackground: "#00FF00" } : {});

    try {
      const canvas = new OffscreenCanvas(2, 1);
      const context = canvas.getContext("2d")!;
      context.drawImage(image, 0, 0);

      const red = Array.from(context.getImageData(0, 0, 1, 1).data);
      const background = Array.from(context.getImageData(1, 0, 1, 1).data);

      return { red, background };

    } finally {
      image.close();
    }

  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function useTransferredBitmapAfterRetirement() {
  const source = `
    self.onmessage = ({ data: { id } }) => {
      const canvas = new OffscreenCanvas(2, 2);
      const context = canvas.getContext("2d");
      context.fillStyle = "#ff0000";
      context.fillRect(0, 0, 2, 2);

      const bitmap = canvas.transferToImageBitmap();
      self.postMessage({ id, value: bitmap }, [bitmap]);
    };
  `;

  const url = URL.createObjectURL(new Blob([source], { type: "text/javascript" }));
  const pool = new WorkerPool(1, { idleTimeout: 30 });

  let terminated = 0;

  class BitmapWorker extends WorkerClient<null, ImageBitmap> {
    readonly worker = trackedWorker(url, () => terminated++);
  }

  try {
    const bitmap = await pool.run(BitmapWorker, null);
    await delay(80);

    const canvas = new OffscreenCanvas(2, 2);
    const context = canvas.getContext("2d")!;
    context.drawImage(bitmap, 0, 0);

    const pixel = [...context.getImageData(0, 0, 1, 1).data];

    const element = document.createElement("canvas");
    element.width = 2;
    element.height = 2;

    const webgl = new WebGLCanvasContext(element);
    const frame = new SpriteFrame(bitmap, { x: 0, y: 0, width: 2, height: 2 }, {
      opacity: 1, scale: 1, flipX: false, flipY: false
    });

    webgl.drawFrame(frame, 0, 0);

    const gl = element.getContext("webgl2")!;
    const webglPixel = new Uint8Array(4);
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, webglPixel);

    webgl.destroy();
    bitmap.close();

    return { terminated, pixel, webglPixel: [...webglPixel] };

  } finally {
    pool.destroy();
    URL.revokeObjectURL(url);
  }
}

export async function useRealSpriteWithPersistentWorker() {
  const image = await loadSprite(
    "/src/game/sprites/backgrounds/buildings/ruins/city-ruined-residence.webp",
    { removeBackground: true }
  );

  const sample = () => {
    const canvas = new OffscreenCanvas(64, 64);
    const context = canvas.getContext("2d", { willReadFrequently: true })!;
    context.drawImage(image, 0, 0, 64, 64);

    return context.getImageData(0, 0, 64, 64).data.reduce((sum, value) => sum + value, 0);
  };

  const before = sample();
  await delay(250);
  const after = sample();

  return { before, after, width: image.width, height: image.height };
}

function trackedWorker(url: string, onTerminate: () => void) {
  const worker = new Worker(url);
  const terminate = worker.terminate.bind(worker);

  worker.terminate = () => {
    onTerminate();
    terminate();
  };

  return worker;
}

function delay(ms: number) {
  return new Promise<void>((resolve) => setTimeout(resolve, ms));
}
