import { getAudioContext } from "#engine/audio/context";
import { resolveSoundEffects, type LoadedSoundEffects, type SoundBufferEffect } from "#engine/audio/effects";

import type { LoadedSound, LoadedSoundOptions, LoadSoundOptions } from "#engine/audio/types";

const sounds = new Map<string, Promise<AudioBuffer>>();
const processedSounds = new Map<string, Promise<AudioBuffer>>();

export function createLoadedSound({ buffer, effects, ...options }: LoadedSoundOptions): LoadedSound {
  const resolved = effects == null ? [] : resolveSoundEffects(effects);
  const processors = getBufferEffects(resolved);

  if (processors.length > 0) {
    buffer = applyBufferEffects(buffer, processors);
  }

  return withSoundEffects({ ...options, buffer }, resolved);
}

export async function loadSound(url: string, { effects, ...options }: LoadSoundOptions): Promise<LoadedSound> {
  const resolved = effects == null ? [] : resolveSoundEffects(effects);
  const processors = getBufferEffects(resolved);
  const buffer = await (processors.length === 0 ? loadSoundBuffer(url) : loadProcessedSoundBuffer(url, processors));
  return withSoundEffects({ ...options, buffer }, resolved);
}

export function loadSoundBuffer(url: string): Promise<AudioBuffer> {
  const existing = sounds.get(url);

  if (existing != null) {
    return existing;
  }

  const base = import.meta.env.BASE_URL;
  const isPublicPath = url.startsWith("/") && !url.startsWith("//") && !url.startsWith(base);
  const source = isPublicPath ? `${base}${url.slice(1)}` : url;

  const pending = fetch(source).then(async (response) => {
    if (!response.ok) {
      throw new Error(`Cannot load sound "${source}": HTTP ${response.status}`);
    }

    return getAudioContext().decodeAudioData(await response.arrayBuffer());
  });

  sounds.set(url, pending);
  void pending.catch(() => sounds.delete(url));

  return pending;
}

function loadProcessedSoundBuffer(url: string, effects: readonly SoundBufferEffect[]): Promise<AudioBuffer> {
  const key = JSON.stringify([url, ...effects.map(({ cacheKey }) => cacheKey)]);
  const existing = processedSounds.get(key);

  if (existing != null) {
    return existing;
  }

  const pending = loadSoundBuffer(url).then((buffer) => applyBufferEffects(buffer, effects));

  processedSounds.set(key, pending);
  void pending.catch(() => processedSounds.delete(key));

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

function applyBufferEffects(buffer: AudioBuffer, effects: readonly SoundBufferEffect[]): AudioBuffer {
  const copy = new AudioBuffer({
    length: buffer.length,
    numberOfChannels: buffer.numberOfChannels,
    sampleRate: buffer.sampleRate
  });

  for (let channel = 0; channel < buffer.numberOfChannels; channel++) {
    copy.copyToChannel(buffer.getChannelData(channel), channel);
  }

  for (const effect of effects) {
    effect.apply(copy);
  }

  return copy;
}

function withSoundEffects(sound: LoadedSound, effects: LoadedSoundEffects): LoadedSound {
  const playback = effects.filter((effect) => effect.volume != null || effect.envelope != null);
  return playback.length === 0 ? sound : { ...sound, effects: playback };
}
