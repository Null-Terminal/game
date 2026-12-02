import { cast } from "#utils/cast";
import { isInRange, isPositive } from "#utils/validators";

import { EventEmitter, handler } from "#lib/event-emitter";

import { preferredRenderBackend, isRenderBackend } from "#engine/game/render-canvas/backend";

import type { BaseGameSettings, SettingsValues } from "#engine/game/settings/types";
import type { GameStorage } from "#engine/storage";

export type * from "#engine/game/settings/types";

const baseDefaults: BaseGameSettings = {
  audio: { master: 1, effects: 1, music: 1 },
  sleep: null,
  arenas: null,
  debug: { objects: false, backgroundSeams: false },
  renderer: preferredRenderBackend
};

const optionalSettings = new Map([
  ["sleep", "distanceScreens"],
  ["arenas", "autoUnload"]
]);

export class GameSettings<T extends object = object> {
  static async load<T extends object>(defaults: T, storage: GameStorage): Promise<GameSettings<T>> {
    const settings = new GameSettings(defaults, storage);

    try {
      const saved = await storage.get("settings", "game");
      const current = cast<Record<string, unknown>>(settings.#values);

      const merged = settings.#mergeValues(current, saved) as SettingsValues<T>;
      const invalidRenderer = !isRenderBackend(merged.renderer);

      if (invalidRenderer) {
        merged.renderer = settings.#values.renderer;
      }

      settings.#validateSettings(merged);
      settings.#values = merged;

      if (invalidRenderer) {
        void settings.#save();
      }

    } catch (err) {
      console.warn("Could not load game settings", err);
      settings.#values = structuredClone({ ...baseDefaults, ...defaults });
    }

    return settings;
  }

  readonly emitter = new EventEmitter({
    change: handler<PropertyKey>()
  });

  readonly events = this.emitter.events;

  #values: SettingsValues<T>;
  readonly #storage: GameStorage | null;
  #saving: Promise<void> = Promise.resolve();

  constructor(defaults: T, storage: GameStorage | null = null) {
    this.#values = structuredClone({ ...baseDefaults, ...defaults });
    this.#validateSettings(this.#values);
    this.#storage = storage;
  }

  get<K extends keyof SettingsValues<T>>(key: K): Readonly<SettingsValues<T>[K]> {
    return this.#values[key];
  }

  set<K extends keyof SettingsValues<T>>(key: K, value: SettingsValues<T>[K]) {
    const next = structuredClone({ ...this.#values, [key]: value });

    this.#validateSettings(next);
    this.#values = next;

    const saved = this.#save();
    this.events.change.emit(key);
    return saved;
  }

  #save() {
    const storage = this.#storage;

    if (storage == null) {
      return this.#saving;
    }

    const snapshot = structuredClone(this.#values);
    const saved = this.#saving.then(() => storage.put("settings", "game", snapshot));
    this.#saving = saved.catch((error) => {
      console.warn("Could not save game settings", error);
    });

    return saved;
  }

  #validateSettings(settings: BaseGameSettings) {
    if (!isRenderBackend(settings.renderer)) {
      throw new TypeError("Renderer must be 2d or webgl");
    }

    for (const volume of Object.values(settings.audio)) {
      if (!isInRange(volume, 0, 1)) {
        throw new RangeError("Audio volume must be between 0 and 1");
      }
    }

    const { sleep } = settings;

    if (sleep != null && !isPositive(sleep.distanceScreens)) {
      throw new RangeError("Sleep distance must be positive");
    }

    const { arenas } = settings;

    if (arenas != null && typeof arenas.autoUnload !== "boolean") {
      throw new TypeError("Arena autoUnload must be a boolean");
    }
  }

  #mergeValues(
    defaults: Record<string, unknown>,
    stored: unknown,
    root = true
  ): Record<string, unknown> {
    if (typeof stored !== "object" || stored == null || Array.isArray(stored)) {
      return defaults;
    }

    const result: Record<string, unknown> = {};

    for (const [key, value] of Object.entries(defaults)) {
      const saved = (stored as Record<string, unknown>)[key];
      const option = root ? optionalSettings.get(key) : undefined;

      if (option != null) {
        if (saved === null) {
          result[key] = null;

        } else if (typeof saved === "object" && option in saved && !Array.isArray(saved)) {
          result[key] = { [option]: (saved as Record<string, unknown>)[option] };

        } else {
          result[key] = value;
        }

      } else if (typeof value === "object" && value != null && !Array.isArray(value)) {
        result[key] = this.#mergeValues(value as Record<string, unknown>, saved, false);

      } else if (typeof saved === typeof value && (typeof saved !== "number" || Number.isFinite(saved))) {
        result[key] = saved;

      } else {
        result[key] = value;
      }
    }

    return result;
  }
}
