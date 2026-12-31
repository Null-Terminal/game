import { ProceduralFrame } from "#engine/rendering";

import type { MotionLineMode, MotionLineProfiles, MotionLineSettings } from "#game/characters/person-object/effects/motion-lines/types";

export function createMotionLines(settings: MotionLineSettings, profiles: MotionLineProfiles) {
  const frameCache = new Map<string, ProceduralFrame>();

  const {
    frameHeight, phaseCount, lanePhaseOffset, minSpeed, fullOpacitySpeed,
    lineColor, lineWidth, lineLengths, strongLineOpacity, faintLineOpacity
  } = settings;

  return { getFrame, getOpacity, profiles };

  function getOpacity(speed: number) {
    if (speed <= minSpeed) {
      return 0;
    }

    return Math.sqrt(Math.min(1, (speed - minSpeed) / (fullOpacitySpeed - minSpeed)));
  }

  function getFrame(mode: MotionLineMode, flipX: boolean, elapsed: number): ProceduralFrame {
    const { phaseDuration, frameWidth, lanePositions, tilt } = profiles[mode];

    const phase = Math.floor(elapsed / phaseDuration) % phaseCount;
    const key = `${mode}:${Number(flipX)}:${phase}`;

    let frame = frameCache.get(key);

    if (frame == null) {
      frame = new ProceduralFrame(frameWidth, frameHeight, (ctx) => {
        if (flipX) {
          ctx.translate(frameWidth, 0);
          ctx.scale(-1, 1);
        }

        ctx.lineWidth = lineWidth;
        ctx.lineCap = "round";
        ctx.strokeStyle = lineColor;

        lanePositions.forEach((lane, index) => {
          const progress = ((phase + index * lanePhaseOffset) % phaseCount) / phaseCount;
          const peakOpacity = index % 2 === 0 ? strongLineOpacity : faintLineOpacity;

          // Полоса плавно появляется в начале пути и затухает к концу
          const fade = Math.sin(Math.PI * progress);

          ctx.globalAlpha = peakOpacity * fade;
          ctx.beginPath();

          const length = lineLengths[index]!;

          switch (mode) {
            case "fall": {
              const y = frameHeight - 12 - progress * (frameHeight - 24);
              ctx.moveTo(lane, y);
              ctx.lineTo(lane - 3, y - length);
              break;
            }

            case "sprint": {
              const x = frameWidth - 18 - progress * (frameWidth - 25);
              ctx.moveTo(x, lane);
              ctx.lineTo(x - length, lane + 1);
              break;
            }

            case "hover":
            case "flight": {
              const y = 10 + progress * (frameHeight - 44);
              const x = lane + tilt * (frameHeight / 2 - y);
              ctx.moveTo(x, y);
              ctx.lineTo(x - length * tilt, y + length);
              break;
            }
          }

          ctx.stroke();
        });
      });

      frameCache.set(key, frame);
    }

    return frame;
  }
}
