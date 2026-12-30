// Границы видимой области в мировых координатах
export interface CameraBounds {
  left?: number;
  right?: number;
  top?: number;
  bottom?: number;
}

export interface CameraInsets {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

export interface CameraOptions {
  smoothness?: number;
  bounds?: CameraBounds;

  // Отступы от краёв экрана до мёртвой зоны центра цели в процентах ширины и высоты экрана
  deadZone?: Partial<CameraInsets>;

  // Желаемые отступы от краёв цели до краёв экрана в пикселях
  margin?: Partial<CameraInsets>;
}

export interface ResolvedCameraOptions {
  smoothness: number;
  bounds: Readonly<CameraBounds>;
  deadZone: Readonly<CameraInsets>;
  margin: Readonly<CameraInsets>;
}
