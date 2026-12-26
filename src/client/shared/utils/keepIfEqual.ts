export function keepIfEqual<T>(previous: T | undefined, next: T): T {
  if (previous === undefined) return next;
  return JSON.stringify(previous) === JSON.stringify(next) ? previous : next;
}
