import type { FrameAnchor, FrameAnchors } from "#lib/animation-definition";

import { ProceduralFrame } from "#engine/rendering";

import type { JetpackExhaustSettings } from "#game/characters/person-object/effects/jetpack-exhaust/types";

export function createJetpackExhaust(settings: JetpackExhaustSettings) {
  const frameCache = new Map<string, ProceduralFrame>();

  const {
    frameWidth, frameHeight,
    phaseDuration, boostedLengthMultiplier, rearPhaseOffset,
    originY, flamePhases
  } = settings;

  return { getFrame, originY };

  function getFrame(
    anchors: FrameAnchors,
    scale: number,
    flipX: boolean,
    now: number,
    boosted: boolean
  ): ProceduralFrame | undefined {
    const front = anchors["jetpackFront"];
    const frontTip = anchors["jetpackFrontTip"];

    const rear = anchors["jetpackRear"];
    const rearTip = anchors["jetpackRearTip"];

    if (front == null || frontTip == null || rear == null || rearTip == null) {
      return;
    }

    const phase = Math.floor(now / phaseDuration) % flamePhases.length;

    const frontAxis = `${front.x},${front.y},${frontTip.x},${frontTip.y}`;
    const rearAxis = `${rear.x},${rear.y},${rearTip.x},${rearTip.y}`;

    const key = `${frontAxis}:${rearAxis}:${scale}:${Number(flipX)}:${phase}:${Number(boosted)}`;

    let frame = frameCache.get(key);

    if (frame == null) {
      frame = new ProceduralFrame(frameWidth, frameHeight, (ctx) => {
        const lengthMultiplier = boosted ? boostedLengthMultiplier : 1;
        ctx.translate(frameWidth / 2, originY);
        ctx.scale(flipX ? -1 : 1, 1);

        // Задняя струя мерцает со сдвигом относительно передней
        const rearPhase = (phase + rearPhaseOffset) % flamePhases.length;
        ctx.save();
        ctx.translate((rear.x - front.x) * scale, (rear.y - front.y) * scale);
        drawJet(ctx, rear, rearTip, scale, rearPhase, true, lengthMultiplier);
        ctx.restore();

        drawJet(ctx, front, frontTip, scale, phase, false, lengthMultiplier);
      });

      frameCache.set(key, frame);
    }

    return frame;
  }

  function drawJet(
    ctx: OffscreenCanvasRenderingContext2D,
    start: FrameAnchor,
    tip: FrameAnchor,
    scale: number,
    phase: number,
    rear: boolean,
    lengthMultiplier: number
  ) {
    const dx = start.x - tip.x;
    const dy = tip.y - start.y;
    const length = Math.hypot(dx, dy) * scale * lengthMultiplier;

    ctx.rotate(Math.atan2(dx, dy));
    ctx.globalAlpha = rear ? 0.8 : 0.95;

    drawFlame(ctx, length, phase, rear ? 0.5 : 0.6);
  }

  function drawFlame(ctx: OffscreenCanvasRenderingContext2D, jetLength: number, phase: number, widthScale: number) {
    const { lengthMultiplier, width: phaseWidth, core, edge } = flamePhases[phase]!;

    const length = jetLength * lengthMultiplier;
    const width = phaseWidth * widthScale;

    const sway = phase % 3 - 1;
    const glow = ctx.createLinearGradient(0, 0, 0, length);

    glow.addColorStop(0, "#FFFBDC");
    glow.addColorStop(0.25, core);
    glow.addColorStop(0.65, edge);
    glow.addColorStop(0.85, edge + "AA");
    glow.addColorStop(1, edge + "00");

    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.moveTo(-1.5 * widthScale, 1);
    ctx.bezierCurveTo(-width, length * 0.22, -width * 0.8, length * 0.55, sway, length);
    ctx.bezierCurveTo(width * 0.65, length * 0.54, width, length * 0.22, 1.5 * widthScale, 1);
    ctx.closePath();
    ctx.fill();
  }
}
