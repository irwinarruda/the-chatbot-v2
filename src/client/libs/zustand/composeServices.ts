type UnionToIntersection<Union> = (
  Union extends unknown
    ? (value: Union) => void
    : never
) extends (value: infer Intersection) => void
  ? Intersection
  : never;

export function composeServices<const Services extends readonly object[]>(
  ...services: Services
) {
  const composed: Record<string, unknown> = {};
  for (const service of services) {
    for (const [key, value] of Object.entries(service)) {
      if (Object.hasOwn(composed, key)) {
        throw new Error(`Two services define the store key "${key}"`);
      }
      composed[key] = value;
    }
  }
  return composed as UnionToIntersection<Services[number]>;
}
