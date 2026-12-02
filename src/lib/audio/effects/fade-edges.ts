export interface FadeEdgesOptions {
  readonly inMs: number;
  readonly outMs: number;
}

// Плавно сводит края буфера к нулю, изменяя его на месте
export function fadeEdges(buffer: AudioBuffer, { inMs, outMs }: FadeEdgesOptions) {
  const fadeIn = fadeLength(buffer, inMs);
  const fadeOut = fadeLength(buffer, outMs);

  const inSteps = Math.max(1, fadeIn - 1);
  const outSteps = Math.max(1, fadeOut - 1);

  for (let channel = 0; channel < buffer.numberOfChannels; channel++) {
    const samples = buffer.getChannelData(channel);

    for (let index = 0; index < fadeIn; index++) {
      samples[index] = samples[index]! * index / inSteps;
    }

    for (let offset = 0; offset < fadeOut; offset++) {
      const index = samples.length - 1 - offset;
      samples[index] = samples[index]! * offset / outSteps;
    }
  }
}

function fadeLength(buffer: AudioBuffer, milliseconds: number) {
  if (!Number.isFinite(milliseconds) || milliseconds < 0) {
    throw new RangeError("Audio fade duration must be finite and nonnegative");
  }

  if (milliseconds === 0) {
    return 0;
  }

  return Math.min(buffer.length, Math.max(1, Math.round(milliseconds * buffer.sampleRate / 1000)));
}
