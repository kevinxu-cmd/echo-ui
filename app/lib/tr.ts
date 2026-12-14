import i18next, { type i18n } from "i18next";

type InstanceResolver = () => i18n | undefined;

let resolveInstance: InstanceResolver | undefined;

export function setTrResolver(resolver: InstanceResolver | undefined): void {
  resolveInstance = resolver;
}

export const tr = ((...args: unknown[]) => {
  const instance = resolveInstance?.() ?? i18next;
  return Reflect.apply(instance.t, instance, args);
}) as unknown as typeof i18next.t;
