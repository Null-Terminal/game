import type { SoundEffect } from "#engine/audio/effects/types";

interface SoundFalloff {
  // Расстояние до источника в пикселях мира при полной громкости
  readonly near: number;

  // Расстояние до источника в пикселях мира, после которого звук не слышен
  readonly far: number;
}

declare module "#lib/animation-definition/types" {
  interface SoundEffects {
    readonly falloff?: SoundFalloff;
  }
}

export function falloff(settings: unknown): SoundEffect {
  const { near, far } = (settings ?? {}) as Partial<SoundFalloff>;

  const validNear = near != null && Number.isFinite(near) && near >= 0;
  const validFar = far != null && Number.isFinite(far) && validNear && far > near;

  if (!validNear || !validFar) {
    throw new RangeError("Sound falloff must satisfy 0 <= near < far");
  }

  return {
    playback: {
      frameVolumeMultiplier(go) {
        const { camera, canvas } = go.game;
        const { target } = camera;

        const listenerX = target == null ? camera.x + canvas.width / 2 : target.x + target.width / 2;
        const listenerY = target == null ? camera.y + canvas.height / 2 : target.y + target.height / 2;
        const distance = Math.hypot(go.x + go.width / 2 - listenerX, go.y + go.height / 2 - listenerY);

        if (!Number.isFinite(distance) || distance >= far) {
          return 0;
        }

        return distance <= near ? 1 : (far - distance) / (far - near);
      }
    }
  };
}
