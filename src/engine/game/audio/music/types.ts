import type { LoadedSound, LoadSoundOptions } from "#engine/audio";

export interface MusicTrack {
  url: string;

  volume?: number;

  // Длительность перехода к новой громкости того же трека в секундах
  volumeFade?: number;

  effects?: LoadSoundOptions["effects"];
}

export interface TrackState extends MusicTrack {
  volume: number;
  sound?: LoadedSound;
  offset: number;
}
