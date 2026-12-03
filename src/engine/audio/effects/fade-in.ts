import { fadeDuration } from "#engine/audio/effects/fade";

import type { SoundEffect } from "#engine/audio/effects/types";

export function fadeIn(settings: unknown): SoundEffect {
  const seconds = fadeDuration(settings);

  return {
    playback: {
      envelope: {
        start(gain, now, duration) {
          if (seconds > 0 && duration > 0) {
            gain.setValueAtTime(0, now);
            gain.linearRampToValueAtTime(1, now + Math.min(seconds, duration));
          }
        }
      }
    }
  };
}
