import { expect, it, vi } from "vitest";

import { cast } from "#utils/cast";

import { EventEmitter, handler } from "#lib/event-emitter";

import { GameObjectRender } from "#engine/game-objects/game-object/render/servant";

import type { RenderPayload } from "#engine/game";
import type { GameObject } from "#engine/game-objects/game-object";
import type { AlignmentX, AlignmentY, BitmapRenderPayload } from "#engine/game-objects/game-object/render/types";

class AlignedRender extends GameObjectRender {
  override readonly alignX: AlignmentX = "center";
  override readonly alignY: AlignmentY = "top";
}

it("aligns a scaled animation before drawing without moving the collision box", () => {
  const { events } = new EventEmitter({
    draw: handler<RenderPayload>(), sleepChange: handler<boolean>(), suspendChange: handler<boolean>()
  });

  const source = { maxWidth: 30, maxHeight: 20 };
  const go = {
    x: 10, y: 20, width: 20, height: 50,
    game: { camera: { x: 5, y: 3 } },
    effects: { scale: 2 },
    animation: { source },
    status: { events },
    redrawEvent: events.draw
  };

  using render = new AlignedRender(cast<GameObject>(go));
  render.visualOffsetX = 3;
  render.visualOffsetY = -2;
  const draw = vi.fn();
  render.setDrawHook(draw);
  events.draw.emit(cast<RenderPayload>({ now: 1, delta: 0 }));

  expect(draw).toHaveBeenCalledWith(expect.objectContaining({ x: -12, y: 25, width: 20, height: 50 }));
  expect(go).toMatchObject({ x: 10, y: 20, width: 20, height: 50 });
  render.clear();
  expect(render.visualOffsetX).toBe(0);
  expect(render.visualOffsetY).toBe(0);
});

it("keeps the visible edge of a sprite wider than its owner", () => {
  const go = { width: 10, height: 10, canvas: { canvas: { width: 100, height: 100 } } };
  using render = new AlignedRender(cast<GameObject>(go));
  const image = { width: 40, height: 10 };
  const animation = { maxWidth: 40, maxHeight: 10, getSpriteFrames: () => ({ get: () => image }) };
  const drawFrame = vi.fn();
  render.drawBitmap(cast<BitmapRenderPayload>({
    x: -30, y: 0, scale: 1, animation,
    ctx: { drawFrame }, toCanvasTop: () => 90
  }));

  expect(drawFrame).toHaveBeenCalledWith(image, -30, 90, 40, 10);
});
