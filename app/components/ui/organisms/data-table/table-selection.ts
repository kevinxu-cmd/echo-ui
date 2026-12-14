export function toggleKey(selected: ReadonlySet<string>, key: string): Set<string> {
  const next = new Set(selected);
  if (next.has(key)) next.delete(key);
  else next.add(key);
  return next;
}

export function toggleAll(selected: ReadonlySet<string>, keys: string[]): Set<string> {
  const next = new Set(selected);
  const allIn = keys.length > 0 && keys.every((k) => next.has(k));
  if (allIn) {
    for (const k of keys) next.delete(k);
  } else {
    for (const k of keys) next.add(k);
  }
  return next;
}

export function selectionState(selected: ReadonlySet<string>, keys: string[]): "none" | "some" | "all" {
  if (keys.length === 0) return "none";
  const count = keys.reduce((n, k) => n + (selected.has(k) ? 1 : 0), 0);
  return count === 0 ? "none" : count === keys.length ? "all" : "some";
}
