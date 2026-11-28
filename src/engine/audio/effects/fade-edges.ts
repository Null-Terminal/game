import { fadeEdges as fadeBufferEdges, type FadeEdgesOptions } from "#lib/audio/effects";

import type { SoundEffect } from "#engine/audio/effects/types";

declare module "#lib/animation-definition/types" {
  interface SoundEffects {
    readonly fadeEdges?: FadeEdgesOptions;
  }
}

export function fadeEdges(settings: unknown): SoundEffect {
  const { inMs, outMs } = (settings ?? {}) as Partial<FadeEdgesOptions>;

  const validFadeIn = inMs != null && Number.isFinite(inMs) && inMs >= 0;
  const validFadeOut = outMs != null && Number.isFinite(outMs) && outMs >= 0;

  if (!validFadeIn || !validFadeOut) {
    throw new RangeError("Sound fadeEdges durations must be finite non-negative numbers");
  }

  return {
    buffer: {
      cacheKey: JSON.stringify(["fadeEdges", inMs, outMs]),

      apply(buffer) {
        fadeBufferEdges(buffer, { inMs, outMs });
      }
    }
  };
}
