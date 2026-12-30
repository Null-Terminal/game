export interface SpriteDescriptor extends SpriteRegion {
  duration: number;
  spriteId: string;

  // Якоря в пикселях от левого верхнего угла кадра
  anchors?: FrameAnchors | undefined;
}

export type FrameAnchors = Readonly<Record<string, FrameAnchor>>;

export interface FrameAnchor {
  // Левый верхний угол якоря
  readonly x: number;
  readonly y: number;

  // Каждый пропущенный размер равен нулю, без обоих размеров якорь задаёт точку
  readonly width?: number;
  readonly height?: number;
}

export interface SpriteRegion {
  x: number;
  y: number;
  width: number;
  height: number;
}
