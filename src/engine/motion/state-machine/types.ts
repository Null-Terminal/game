import type { Step } from "#engine/motion/chain";

export type MotionState = string | number;

export interface MotionStateSteps<Before, After> {
  beforeMove: Step<Before>;
  afterMove: Step<After>;
}

export interface MotionMachineState<State extends MotionState> {
  readonly current: State;
  to(next: State): () => void;
}

export interface MotionMachineDefinition<State extends MotionState, Before, After> {
  states: ReadonlyMap<State, MotionStateSteps<Before, After>>;
  prepare?: Step<Before>;
  finish?: Step<Before>;
}
