import { WorkerClient, WorkerPool } from "#lib/worker-pool";

import { bakeSprite } from "#engine/animation/bake-sprite";

import type { LoadSpriteOptions, SpriteLoadData } from "#engine/animation/types";

const spriteCache = new Map<string, Promise<ImageBitmap>>();
const MAX_SPRITE_WORKERS = 4;

class SpriteWorker extends WorkerClient<SpriteLoadData, ImageBitmap> {
  readonly worker = new Worker(new URL("./load-sprite-worker.ts", import.meta.url), { type: "module" });
}

const workerPool = typeof Worker === "undefined" ?
  null :
  new WorkerPool(getSpriteWorkerLimit(), { idleTimeout: null });

export function loadSprite(url: string, opts: LoadSpriteOptions = {}): Promise<ImageBitmap> {
  const { removeBackground = false, tolerance = 5 } = opts ?? {};

  const cacheKey = [url, removeBackground, tolerance].join("_");

  const fromCache = spriteCache.get(cacheKey);

  if (fromCache != null) {
    return fromCache;
  }

  const promise = loadSpriteUncached(url, opts);

  spriteCache.set(cacheKey, promise);

  return promise;
}

async function loadSpriteUncached(url: string, options: LoadSpriteOptions): Promise<ImageBitmap> {
  const response = await fetch(url);

  if (!response.ok) {
    throw new Error(`Failed to load sprite ${url}: ${response.status}`);
  }

  const payload: SpriteLoadData = {
    headers: { contentType: response.headers.get("content-type") ?? "image/webp" },
    data: await response.arrayBuffer(),
    options
  };

  if (workerPool == null) {
    return bakeSprite(payload);
  }

  return workerPool.run(SpriteWorker, payload, [payload.data]);
}

function getSpriteWorkerLimit(): number {
  const query = new URLSearchParams(globalThis.location?.search);
  const limit = Number(query.get("spriteWorkers"));

  if (Number.isInteger(limit) && limit >= 1 && limit <= MAX_SPRITE_WORKERS) {
    return limit;
  }

  const cores = globalThis.navigator?.hardwareConcurrency ?? 0;
  return cores >= 8 ? MAX_SPRITE_WORKERS : 1;
}
