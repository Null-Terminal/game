export interface HintSettings {
  // Оформление текста и плашки
  font: string;
  textColor: string;
  backgroundColor: string | null;

  // Отступы текста внутри плашки в пикселях
  paddingX: number;
  paddingY: number;

  // Смещение по горизонтали и зазор над объектом в пикселях
  offsetX: number;
  gap: number;
}
