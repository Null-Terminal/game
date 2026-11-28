import { registerSoundEffect } from "#engine/audio/effects";
import * as soundEffects from "#engine/audio/effects/catalog";


for (const [name, factory] of Object.entries(soundEffects)) {
  registerSoundEffect(name, factory);
}
