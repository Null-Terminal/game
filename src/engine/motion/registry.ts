export class MotionRegistry<Handlers> {
  get handlers(): Readonly<Handlers> {
    return this.#handlers as Handlers;
  }

  readonly #handlers: Partial<Handlers> = {};

  register(handlers: Partial<Handlers>) {
    Object.assign(this.#handlers, handlers);
  }
}
