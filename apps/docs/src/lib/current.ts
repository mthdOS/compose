/** The sidebar link for what is on screen. lib/navigation.ts sets it, and the navigation shows it. */
let href: string | undefined;
const listeners = new Set<() => void>();

/** Unset until the first change of page. Until then the page's own address says it. */
export const get = (): string | undefined => href;

export function set(next: string): void {
  if (next === href) return;
  href = next;
  for (const listener of listeners) listener();
}

export function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
