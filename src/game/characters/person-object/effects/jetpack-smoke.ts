import { ProceduralFrame } from "#engine/rendering";

import type { JetpackSmokeSettings } from "#game/characters/person-object/effects/jetpack-smoke/types";
import type { ThrustDirection } from "#game/characters/person-object/motion/types";

export function createJetpackSmoke(settings: JetpackSmokeSettings) {
  const frameCache = new Map<string, ProceduralFrame>();

  const {
    frameWidth, frameHeight, frameDuration, frameCount,
    originY, puffs, angleByDirection, gradientStops
  } = settings;

  const duration = frameDuration * frameCount;

  return { getFrame, duration, originY };

  function getFrame(
    elapsed: number,
    flipX: boolean,
    direction: ThrustDirection,
    ignition: boolean
  ): ProceduralFrame {
    const phase = Math.floor(elapsed / frameDuration);
    const key = `${phase}:${Number(flipX)}:${direction}:${Number(ignition)}`;

    let frame = frameCache.get(key);

    if (frame == null) {
      frame = new ProceduralFrame(frameWidth, frameHeight, (ctx) => {
        ctx.translate(frameWidth / 2, originY);
        ctx.scale(flipX ? -1 : 1, 1);
        ctx.rotate(angleByDirection[direction]);

        const progress = (phase + 0.5) / frameCount;
        const travelMultiplier = ignition ? 1 : 0.75;

        for (const { spreadX, startY, travelY, radius: baseRadius, startDelay } of puffs) {
          const age = (progress - startDelay) / (1 - startDelay);

          if (age <= 0) {
            continue;
          }

          const drift = Math.sqrt(age);

          const x = spreadX * drift * 1.24;
          const y = startY * 0.38 + travelY * travelMultiplier * drift;

          const radius = baseRadius * (0.82 + drift * 2.15);
          const opacity = Math.min(1, age * 14) * (1 - age) ** 1.35;

          const puff = ctx.createRadialGradient(x, y, radius * 0.18, x, y, radius);

          for (const { offset, color } of gradientStops) {
            puff.addColorStop(offset, color);
          }

          ctx.globalAlpha = opacity * 0.94;
          ctx.fillStyle = puff;
          ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
        }
      });

      frameCache.set(key, frame);
    }

    return frame;
  }
}
