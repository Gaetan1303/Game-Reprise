/** Typed, side-effect-free dispatch; handlers own validation and mutation. */
export type CommandHandler<S, R> = (state: S, payload: Readonly<Record<string, unknown>>) => R;

export function dispatchCommand<S, R>(
  handlers: Readonly<Record<string, CommandHandler<S, R> | undefined>>,
  actionId: string, state: S, payload: Readonly<Record<string, unknown>>,
): R | undefined {
  return handlers[actionId]?.(state, payload);
}
