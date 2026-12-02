interface SoundFade {
  readonly durationMs: number;
}

declare module "#lib/animation-definition/types" {
  interface SoundEffects {
    readonly fadeIn?: SoundFade;
    readonly fadeOut?: SoundFade;
  }
}

export function fadeDuration(settings: unknown) {
  const { durationMs } = (settings ?? {}) as Partial<SoundFade>;

  if (durationMs == null || !Number.isFinite(durationMs) || durationMs < 0) {
    throw new RangeError("Sound fade durationMs must be a finite non-negative number");
  }

  return durationMs / 1000;
}
