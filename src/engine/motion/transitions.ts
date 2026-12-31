import type { MotionState } from "#engine/motion/state-machine";

export type Condition<Context> = (context: Context) => boolean;

export interface Transition<State extends MotionState, Context> {
  from: State;
  when: Condition<Context>;
  to: State;
}

export function findTransition<State extends MotionState, Context, Rule extends Transition<State, Context>>(
  state: State,
  context: Context,
  rules: readonly Rule[]
) {
  return rules.find(({ from, when }) => from === state && when(context));
}

export function all<Context>(...conditions: Condition<Context>[]): Condition<Context> {
  return (context) => conditions.every((condition) => condition(context));
}

export function any<Context>(...conditions: Condition<Context>[]): Condition<Context> {
  return (context) => conditions.some((condition) => condition(context));
}
