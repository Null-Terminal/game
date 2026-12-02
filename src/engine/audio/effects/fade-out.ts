import { fadeDuration } from "#engine/audio/effects/fade";

import type { SoundEffect } from "#engine/audio/effects/types";

export function fadeOut(settings: unknown): SoundEffect {
  const seconds = fadeDuration(settings);

  return {
    playback: {
      envelope: {
        start(gain, now, duration) {
          if (seconds > 0 && Number.isFinite(duration) && duration > 0) {
            gain.setValueAtTime(1, now + Math.max(0, duration - seconds));
            gain.linearRampToValueAtTime(0, now + duration);
          }
        },

        stop(gain, now) {
          if (seconds === 0) {
            return now;
          }

          const volume = gain.value;

          gain.cancelScheduledValues(now);
          gain.setValueAtTime(volume, now);
          gain.linearRampToValueAtTime(0, now + seconds);

          return now + seconds;
        }
      }
    }
  };
}
