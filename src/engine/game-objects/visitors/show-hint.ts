import { defaultHintSettings } from "#engine/game-objects/visitors/show-hint/defaults";

import type { GameObject } from "#engine/game-objects/game-object";
import type { GameObjectVisitor } from "#engine/game-objects/visitors/types";
import type { HintSettings } from "#engine/game-objects/visitors/show-hint/types";
import type { RenderContext } from "#engine/rendering";

export { defaultHintSettings } from "#engine/game-objects/visitors/show-hint/defaults";
export type { HintSettings } from "#engine/game-objects/visitors/show-hint/types";

type DrawHint = (ctx: RenderContext, owner: GameObject) => void;

const markHintByActor = new WeakMap<GameObject, (owner: GameObject, draw: DrawHint) => void>();

export function showHint(text: string, options: Partial<HintSettings> = {}): GameObjectVisitor {
  const settings = { ...defaultHintSettings, ...options };
  const draw: DrawHint = (ctx, owner) => drawHint(ctx, owner, text, settings);

  return (owner, actor) => {
    if (canSeeHint(actor)) {
      const markHint = markHintByActor.get(actor) ?? trackHint(actor);
      markHint(owner, draw);
    }
  };
}

function canSeeHint(actor: GameObject) {
  return actor.game.camera.target === actor && !actor.status.sleeping;
}

function trackHint(actor: GameObject) {
  let owner: GameObject | undefined;
  let draw: DrawHint | undefined;

  const subscription = actor.canvas.events.ui.on(({ ctx }) => {
    const current = owner;
    const renderHint = draw;

    owner = undefined;
    draw = undefined;

    const hasHint = current != null && renderHint != null;
    const ownerUnavailable = current?.destroyed || current?.status.sleeping;

    if (!hasHint || ownerUnavailable || !canSeeHint(actor)) {
      subscription.sleep();
      return;
    }

    renderHint(ctx, current);
  });

  const markHint = (nextOwner: GameObject, nextDraw: DrawHint) => {
    if (owner == null || owner.destroyed) {
      owner = nextOwner;
      draw = nextDraw;
    }

    subscription.wake();
  };

  markHintByActor.set(actor, markHint);
  actor.onDestroy(() => {
    subscription.dispose();
    markHintByActor.delete(actor);
  });

  return markHint;
}

function drawHint(ctx: RenderContext, owner: GameObject, text: string, settings: HintSettings) {
  const { fillStyle, font } = ctx;
  const { camera, canvas } = owner.game;
  const { textColor, backgroundColor, paddingX, paddingY, offsetX, gap } = settings;

  ctx.font = settings.font;

  const { width, fontBoundingBoxAscent: ascent, fontBoundingBoxDescent: descent } = ctx.measureText(text);

  const left = owner.x - camera.x + (owner.width - width) / 2 + offsetX;
  const bottom = canvas.height - (owner.y + owner.height - camera.y) - gap;
  const height = ascent + descent + paddingY * 2;

  if (backgroundColor != null) {
    ctx.fillStyle = backgroundColor;
    ctx.fillRect(left - paddingX, bottom - height, width + paddingX * 2, height);
  }

  ctx.fillStyle = textColor;
  ctx.fillText(text, left, bottom - descent - paddingY);
  ctx.fillStyle = fillStyle;
  ctx.font = font;
}
