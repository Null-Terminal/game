export type Point = { x: number; y?: number } | { x?: number; y: number };
export type Motion = Point & ({ duration: number; speed?: never } | { speed: number; duration?: never });

declare module "#lib/animation-definition/types" {
  interface AnimationDecorators {
    translate: Point;
    translateTo: Motion;
    moveTo: Motion;
  }
}
