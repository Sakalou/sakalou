interface Confirmation {
  message: string;
  action: string;
  resolve: (accepted: boolean) => void;
}

const key: InjectionKey<ShallowRef<Confirmation | undefined>> = Symbol('confirmation');

export function provideConfirmation() {
  const pending = shallowRef<Confirmation>();
  provide(key, pending);

  return pending;
}

export function useConfirmation() {
  const pending = inject(key);
  if (!pending) throw new Error('Для подтверждения нужен provideConfirmation()');

  let current: Confirmation | undefined;

  onScopeDispose(() => current?.resolve(false));

  return (message: string, action: string) => {
    if (pending.value) return Promise.resolve(false);

    return new Promise<boolean>((resolve) => {
      current = pending.value = {
        message,
        action,
        resolve(accepted) {
          pending.value = current = undefined;
          resolve(accepted);
        }
      };
    });
  };
}
