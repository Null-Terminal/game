import type { RenderBackend } from "#engine/game/render-canvas/types";

export interface SleepSettings {
  // Расстояние до игрока в ширинах и высотах экрана, после которого объект засыпает
  distanceScreens: number;
}

export interface AudioSettings {
  master: number;
  effects: number;
  music: number;
}

export interface ArenasSettings {
  autoUnload: boolean;
}

export interface DebugSettings {
  objects: boolean;
  backgroundSeams: boolean;
}

export interface BaseGameSettings {
  audio: AudioSettings;
  sleep: SleepSettings | null;
  arenas: ArenasSettings | null;
  debug: DebugSettings;
  renderer: RenderBackend;
}

export type SettingsValues<T extends object> = BaseGameSettings & Omit<T, keyof BaseGameSettings>;
