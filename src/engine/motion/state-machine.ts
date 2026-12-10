import type { MotionMachineDefinition, MotionMachineState, MotionState } from "#engine/motion/state-machine/types";

export type {
  MotionMachineDefinition, MotionMachineState, MotionState, MotionStateSteps
} from "#engine/motion/state-machine/types";

export function createMotionMachine<State extends MotionState, Before, After>(
  initial: State,
  configure: (machine: MotionMachineState<State>) => MotionMachineDefinition<State, Before, After>
) {
  let current = initial;

  const state: MotionMachineState<State> = {
    get current() {
      return current;
    },

    to(next) {
      return () => {
        current = next;
      };
    }
  };

  const definition = configure(state);

  const getActiveStep = () => {
    const active = definition.states.get(current);

    if (active == null) {
      throw new Error(`Motion state "${current}" is not registered`);
    }

    return active;
  };

  return {
    get current() {
      return current;
    },

    reset: state.to(initial),

    beforeMove(frame: Before) {
      definition.prepare?.(frame);
      getActiveStep().beforeMove(frame);
      definition.finish?.(frame);
    },

    afterMove(frame: After) {
      getActiveStep().afterMove(frame);
    }
  };
}
