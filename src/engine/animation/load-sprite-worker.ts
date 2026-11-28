/// <reference lib="webworker" />

import type { WorkerRequest, WorkerResponse } from "#lib/worker-pool";

import { bakeSprite } from "#engine/animation/bake-sprite";

import type { SpriteLoadData } from "#engine/animation/types";

const scope = self as DedicatedWorkerGlobalScope;

scope.addEventListener("message", async ({ data: { id, payload } }: MessageEvent<WorkerRequest<SpriteLoadData>>) => {
  try {
    const bitmap = await bakeSprite(payload);
    scope.postMessage({ id, value: bitmap } satisfies WorkerResponse<ImageBitmap>, [bitmap]);

  } catch (err) {
    scope.postMessage({ id, error: String(err) } satisfies WorkerResponse<ImageBitmap>);
  }
});
