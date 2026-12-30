import type { Animation } from "#engine/animation";

export interface ComponentOptions {
  // Имя объекта для отладки и инспектора
  name?: string;

  // Анимация объекта в пределах его bbox
  show?: Animation;
}
