import type { AudioCategory, SoundEffects } from "#lib/animation-definition";

import { resolveSoundEffects, type LoadedSoundEffects, type SoundBufferEffect } from "#engine/audio/effects";

export type { AudioCategory, SoundEffects } from "#lib/animation-definition";
export type { LoadedSoundEffects } from "#engine/audio/effects";

let context: AudioContext | null = null;

const sounds = new Map<string, Promise<AudioBuffer>>();

export interface LoadedSound {
  readonly buffer: AudioBuffer;
  readonly loop: boolean;
  readonly volume: number;
  readonly category?: AudioCategory;
  readonly effects?: LoadedSoundEffects;
}

export type LoadSoundOptions = Omit<LoadedSound, "buffer" | "effects"> & { readonly effects?: SoundEffects };
export type LoadedSoundOptions = LoadSoundOptions & { readonly buffer: AudioBuffer };

export function createLoadedSound({ buffer, effects, ...options }: LoadedSoundOptions): LoadedSound {
  const resolved = effects == null ? [] : resolveSoundEffects(effects);
  const processors = getBufferEffects(resolved);

  if (processors.length > 0) {
    const copy = new AudioBuffer({
      length: buffer.length,
      numberOfChannels: buffer.numberOfChannels,
      sampleRate: buffer.sampleRate
    });

    for (let channel = 0; channel < buffer.numberOfChannels; channel++) {
      copy.copyToChannel(buffer.getChannelData(channel), channel);
    }

    applyBufferEffects(copy, processors);
    buffer = copy;
  }

  return withSoundEffects({ ...options, buffer }, resolved);
}

export async function loadLoadedSound(url: string, { effects, ...options }: LoadSoundOptions): Promise<LoadedSound> {
  const resolved = effects == null ? [] : resolveSoundEffects(effects);
  const buffer = await loadBuffer(url, getBufferEffects(resolved));
  return withSoundEffects({ ...options, buffer }, resolved);
}

export function getAudioContext(): AudioContext {
  if (context != null) {
    return context;
  }

  context = new AudioContext();

  const resume = () => {
    if (context?.state === "suspended") {
      void context.resume().catch(() => {});
    }
  };

  document.addEventListener("keydown", resume, { capture: true });
  document.addEventListener("pointerdown", resume, { capture: true });

  return context;
}

export function loadSound(url: string): Promise<AudioBuffer> {
  return loadBuffer(url, []);
}

function loadBuffer(url: string, effects: readonly SoundBufferEffect[]): Promise<AudioBuffer> {
  const key = JSON.stringify([url, ...effects.map(({ cacheKey }) => cacheKey)]);
  const existing = sounds.get(key);

  if (existing != null) {
    return existing;
  }

  const pending = fetch(url).then(async (response) => {
    if (!response.ok) {
      throw new Error(`Cannot load sound "${url}": HTTP ${response.status}`);
    }

    const buffer = await getAudioContext().decodeAudioData(await response.arrayBuffer());

    applyBufferEffects(buffer, effects);
    return buffer;
  });

  sounds.set(key, pending);
  void pending.catch(() => sounds.delete(key));

  return pending;
}

function getBufferEffects(effects: LoadedSoundEffects): SoundBufferEffect[] {
  const processors: SoundBufferEffect[] = [];
  for (const effect of effects) {
    if (effect.buffer != null) {
      processors.push(effect.buffer);
    }
  }

  return processors;
}

function applyBufferEffects(buffer: AudioBuffer, effects: readonly SoundBufferEffect[]) {
  for (const effect of effects) {
    effect.apply(buffer);
  }
}

function withSoundEffects(sound: LoadedSound, effects: LoadedSoundEffects): LoadedSound {
  const playback = effects.filter((effect) => effect.volume != null || effect.envelope != null);
  return playback.length === 0 ? sound : { ...sound, effects: playback };
}
