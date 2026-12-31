import { BackgroundObjectRender } from "#engine/game-objects/background-object";

import type { DebugPart, ObjectRenderPayload } from "#engine/game-objects/game-object";

import type { BackgroundFlowObject } from "#engine/game-objects/background-flow-object";
import type { FlowPosition } from "#engine/game-objects/background-flow-object/layout";
import type { BackgroundFlowRenderState } from "#engine/game-objects/background-flow-object/render/types";

export type { BackgroundFlowRenderState } from "#engine/game-objects/background-flow-object/render/types";

export class BackgroundFlowObjectRender extends BackgroundObjectRender<BackgroundFlowObject> {
  #debugParts: DebugPart[] | null = null;

  drawComposition(frame: ObjectRenderPayload, state: BackgroundFlowRenderState) {
    const { go } = this;

    const factorX = this.getScrollFactor("w");
    const factorY = this.getScrollFactor("h");

    const scrollX = frame.getScrollOffsetX(factorX);
    const scrollY = frame.getScrollOffsetY(factorY);

    go.syncSize();

    frame.x = frame.getScreenX(factorX);
    frame.y = frame.getScreenY(factorY);

    const bounds = this.getVisibleBounds(frame);

    if (bounds == null) {
      return;
    }

    const { scale, opacity, flipX, flipY } = go.effects;

    const frames = state.spriteFrames ??= {
      variants: [],
      scale,
      opacity,
      flipX,
      flipY
    };

    if (frames.scale !== scale || frames.opacity !== opacity || frames.flipX !== flipX || frames.flipY !== flipY) {
      frames.variants.length = 0;
      frames.scale = scale;
      frames.opacity = opacity;
      frames.flipX = flipX;
      frames.flipY = flipY;
    }

    const { width: viewWidth, height: viewHeight } = go.canvas.canvas;

    const stretchWidth = go.options.stretch?.includes("w") ?? false;
    const stretchHeight = go.options.stretch?.includes("h") ?? false;

    const wrapWidth = stretchWidth && !go.options.static?.includes("w");
    const wrapHeight = stretchHeight && !go.options.static?.includes("h");

    const tileWidth = stretchWidth ? this.#getTileSize("w", viewWidth) : Infinity;
    const tileHeight = stretchHeight ? this.#getTileSize("h", viewHeight) : Infinity;

    const originX = Number.isFinite(frame.x) ? frame.x : -scrollX;
    const originBottom = Number.isFinite(frame.y) ? viewHeight - frame.y : viewHeight + scrollY;

    const horizontal = state.direction === "horizontal";
    let layoutEnd = originBottom - bounds.top;

    if (horizontal) {
      layoutEnd = stretchWidth ? tileWidth : bounds.right - originX;

    } else if (stretchHeight) {
      layoutEnd = tileHeight;
    }

    if (layoutEnd > 0) {
      state.layout.extendTo(layoutEnd);
    }

    const stepX = wrapWidth ? Math.max(1, tileWidth - 1) : Infinity;
    const stepY = wrapHeight ? Math.max(1, tileHeight - 1) : Infinity;

    const firstX = wrapWidth ? originX + Math.floor((bounds.left - originX) / stepX) * stepX : originX;
    const originTop = originBottom - tileHeight;
    const firstY = wrapHeight ? originTop + Math.floor((bounds.top - originTop) / stepY) * stepY : bounds.top;

    const showSeams = go.debug.stretchSeamsEnabled;

    for (let tileX = firstX; tileX < bounds.right; tileX += stepX) {
      const left = Math.max(bounds.left, tileX);
      const right = stretchWidth ? Math.min(bounds.right, tileX + tileWidth) : bounds.right;

      if (left >= right) {
        continue;
      }

      for (let tileY = firstY; tileY < bounds.bottom; tileY += stepY) {
        const top = Math.max(bounds.top, tileY);
        const bottom = stretchHeight ? Math.min(bounds.bottom, tileY + tileHeight) : bounds.bottom;

        if (top >= bottom) {
          continue;
        }

        const tileBottom = wrapHeight ? tileY + tileHeight : originBottom;
        this.#drawTile(frame, state, tileX, tileBottom, left, top, right, bottom);

        if (showSeams) {
          go.debug.drawStretchSeams(frame.ctx, {
            x: tileX,
            y: tileY,
            left,
            top,
            right,
            bottom
          }, wrapWidth, wrapHeight);
        }
      }
    }
  }

  #drawTile(
    frame: ObjectRenderPayload,
    state: BackgroundFlowRenderState,
    originX: number,
    originBottom: number,
    left: number,
    top: number,
    right: number,
    bottom: number
  ) {
    const { go } = this;

    const { ctx } = frame;
    const { sequences, direction, maxSize } = state;
    const { variants } = state.spriteFrames!;

    const collectDebugParts = go.debug.enabled;
    const debugParts = collectDebugParts ? this.#debugParts ??= [] : null;

    if (debugParts != null) {
      debugParts.length = 0;
    }

    const { positions } = state.layout;
    const horizontal = direction === "horizontal";
    const localStart = horizontal ? left - originX : originBottom - bottom;
    const localEnd = horizontal ? right - originX : originBottom - top;
    let fitStart = -Infinity;
    let fitEnd = Infinity;
    const { bbox } = go;
    if (go.options.fitSprites && bbox != null) {
      const [minX, minY, maxX, maxY] = bbox;
      const origin = horizontal ?
        originX + frame.getScrollOffsetX(this.getScrollFactor("w")) :
        go.canvas.canvas.height - originBottom + frame.getScrollOffsetY(this.getScrollFactor("h"));

      fitStart = (horizontal ? minX : minY) - origin;
      fitEnd = (horizontal ? maxX : maxY) - origin;
    }
    const firstVisible = this.#findFirstVisiblePosition(positions, localStart, maxSize);

    if (firstVisible === positions.length || positions[firstVisible]!.position >= localEnd) {
      return;
    }

    ctx.save();
    ctx.beginPath();
    ctx.rect(left, top, right - left, bottom - top);
    ctx.clip();

    for (let i = firstVisible; i < positions.length; i++) {
      const { index, position } = positions[i]!;

      if (position >= localEnd) {
        break;
      }

      const sequence = sequences[index]!;
      const spriteSize = horizontal ? sequence.animation.maxWidth : sequence.animation.maxHeight;
      const spriteEnd = position + spriteSize * go.effects.scale;

      if (spriteEnd <= localStart || position < fitStart || spriteEnd > fitEnd) {
        continue;
      }

      const { frameIndex } = sequence;

      const spriteFrames = variants[index] ??= sequence.animation.getSpriteFrames(go.effects);
      const image = spriteFrames.get(frameIndex);

      const x = horizontal ? originX + position : originX;
      const y = horizontal ? originBottom - image.height : originBottom - position - image.height;

      ctx.drawFrame(image, x, y);

      if (debugParts != null) {
        debugParts.push({
          bounds: {
            left: Math.max(left, x),
            top: Math.max(top, y),
            right: Math.min(right, x + image.width),
            bottom: Math.min(bottom, y + image.height)
          },

          animation: sequence.animation,
          frame: sequence.frameIndex,
          name: `sprite ${index}`
        });
      }
    }

    ctx.restore();

    if (debugParts != null) {
      for (const part of debugParts) {
        go.debug.drawPart(frame, part);
      }
    }
  }

  #getTileSize(axis: "w" | "h", fallback: number): number {
    const { bbox } = this.go;

    if (bbox == null) {
      return fallback;
    }

    const min = bbox[axis === "w" ? 0 : 1];
    const max = bbox[axis === "w" ? 2 : 3];

    return Number.isFinite(min) && Number.isFinite(max) ? Math.max(1, max - min) : fallback;
  }

  #findFirstVisiblePosition(positions: readonly FlowPosition[], start: number, maxSize: number): number {
    let from = 0;
    let to = positions.length;

    while (from < to) {
      const middle = (from + to) >>> 1;

      if (positions[middle]!.position < start - maxSize) {
        from = middle + 1;

      } else {
        to = middle;
      }
    }

    return from;
  }
}
