import { LoadedAnimation } from "#engine/animation";
import { ServantObject } from "#engine/game-objects/servant-object";

import type { GameObject } from "#engine/game-objects/game-object";
import type { DebugBounds, DebugPart } from "#engine/game-objects/game-object/debug/types";
import type { ObjectRenderPayload } from "#engine/game-objects/game-object/render";
import type { RenderContext } from "#engine/rendering";

export type * from "#engine/game-objects/game-object/debug/types";

export class GameObjectDebug<T extends GameObject = GameObject> extends ServantObject<T> {
  get enabled() {
    const { bounds, label, inspect } = this.go.options.debug ?? {};
    return this.go.game.settings.get("debug").objects || Boolean(bounds || label || inspect);
  }

  protected readonly boundsColor: string = "#00FFFF";

  constructor(go: T) {
    super(go);
  }

  draw(payload: ObjectRenderPayload, bounds?: Readonly<DebugBounds>) {
    const { x, y } = payload;
    const { width, height } = this.go;

    if (!this.enabled || Number.isNaN(x) || Number.isNaN(y) || Number.isNaN(width) || Number.isNaN(height)) {
      return;
    }

    if (bounds != null) {
      this.#drawDebug(payload, bounds.left, bounds.top, bounds.right, bounds.bottom);
      return;
    }

    const { width: viewWidth, height: viewHeight } = this.go.canvas.canvas;

    const left = Math.max(0, x);
    const right = Number.isFinite(width) ? Math.min(viewWidth, x + width) : viewWidth;
    const rawBottom = viewHeight - y;
    const top = Number.isFinite(height) ? Math.max(0, rawBottom - height) : 0;
    const bottom = Math.min(viewHeight, rawBottom);

    this.#drawDebug(payload, left, top, right, bottom);
  }

  drawPart(payload: ObjectRenderPayload, part: DebugPart) {
    if (!this.enabled) {
      return;
    }

    const { bounds } = part;
    this.#drawDebug(payload, bounds.left, bounds.top, bounds.right, bounds.bottom, part);
  }

  #drawDebug(
    payload: ObjectRenderPayload,
    left: number,
    top: number,
    right: number,
    bottom: number,
    part?: DebugPart
  ) {
    if (left >= right || top >= bottom) {
      return;
    }

    const { ctx } = payload;
    const { bounds, label, inspect } = this.go.options.debug ?? {};
    const showAll = this.go.game.settings.get("debug").objects;

    if (inspect || showAll) {
      const frame = this.#getFrameIndex(payload, part);

      this.go.canvas.inspector.record({
        go: this.go,
        left, top,
        right,
        bottom,
        frame,
        animation: part?.animation ?? this.go.animation.source,
        part: part?.name ?? null
      });
    }

    if (!bounds && !label && !showAll) {
      return;
    }

    ctx.save();

    if (bounds || showAll) {
      ctx.strokeStyle = typeof bounds === "string" ? bounds : part?.color ?? this.boundsColor;
      ctx.lineWidth = 1;
      ctx.strokeRect(left, top, right - left, bottom - top);
    }

    if (label || showAll) {
      this.#drawLabel(ctx, left, top, payload, part);
    }

    ctx.restore();
  }

  #drawLabel(
    ctx: RenderContext,
    left: number,
    top: number,
    payload: ObjectRenderPayload,
    part?: DebugPart
  ) {
    const { go } = this;

    const parts = [go.constructor.name];

    if (go.options.name) {
      parts.push(go.options.name);
    }

    if (part?.name) {
      parts.push(part.name);
    }

    const playing = part?.animation ?? go.animation.source;

    if (playing instanceof LoadedAnimation) {
      const name = playing.name || "animation";
      const frame = this.#getFrameIndex(payload, part);
      parts.push(typeof frame === "number" ? `${name} #${frame + 1}` : name);

    } else if (playing != null) {
      parts.push(playing.name || "procedural");
    }

    const label = parts.join(" · ");
    const labelTop = top >= 16 ? top - 16 : top + 2;

    ctx.font = "12px monospace";
    ctx.fillStyle = "#000000";
    ctx.fillRect(left, labelTop, ctx.measureText(label).width + 6, 15);
    ctx.fillStyle = "#FFFFFF";
    ctx.fillText(label, left + 3, labelTop + 12);
  }

  #getFrameIndex(
    payload: ObjectRenderPayload,
    part?: DebugPart
  ): number | null {
    if (part != null) {
      return part.frame ?? null;
    }

    if (!(this.go.animation.source instanceof LoadedAnimation)) {
      return null;
    }

    if ("frameIndex" in payload && typeof payload.frameIndex === "number") {
      return payload.frameIndex;
    }

    return null;
  }
}
