import { isInRange } from "#utils/validators";

import { GameSettings } from "#engine/game";

import type { GameStorage } from "#engine/storage";

import { defaultDistanceScreens, defaultProjectSettings, minBackgroundDensity } from "#game/settings/defaults";

export async function loadProjectSettings(storage: GameStorage) {
  const settings = await GameSettings.load({
    ...defaultProjectSettings,
    sleep: { distanceScreens: defaultDistanceScreens.sleep },
    arenas: { autoUnload: true }
  }, storage);

  const renderer = settings.get("renderer");

  if (renderer !== "webgl" && renderer !== "2d") {
    settings.set("renderer", defaultProjectSettings.renderer);
  }

  if (!isInRange(settings.get("backgroundDensity"), minBackgroundDensity, 1)) {
    settings.set("backgroundDensity", defaultProjectSettings.backgroundDensity);
  }

  return settings;
}
