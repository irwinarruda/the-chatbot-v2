import type { StateCreator } from "zustand";

const producerPrefix = "$$_computed_";
let producerCount = 0;

type Producer<Store, Computed> = (store: Store) => Computed;

export function compute<Store, Computed extends Partial<Store>>(
  _get: () => Store,
  producer: Producer<Store, Computed>,
) {
  return register(producer);
}

export function computeFrom<
  Store,
  const Dependencies extends readonly unknown[],
  Computed extends Partial<Store>,
>(
  _get: () => Store,
  selectDependencies: (store: Store) => Dependencies,
  producer: Producer<Store, Computed>,
) {
  let cache: { dependencies: Dependencies; computed: Computed } | undefined;
  return register((store: Store) => {
    const dependencies = selectDependencies(store);
    if (!cache || !areEqual(cache.dependencies, dependencies)) {
      cache = { dependencies, computed: producer(store) };
    }
    return cache.computed;
  });
}

export function computed<Store extends object>(
  createState: StateCreator<Store>,
): StateCreator<Store> {
  return (set, get, api) => {
    function setState(
      update: Partial<Store> | ((state: Store) => Partial<Store>),
    ) {
      set((state) => {
        const changes = typeof update === "function" ? update(state) : update;
        return withComputed({ ...state, ...changes });
      });
    }
    api.setState = setState;
    return withComputed(createState(setState, get, api));
  };
}

function register<Store, Computed>(producer: Producer<Store, Computed>) {
  producerCount += 1;
  return { [`${producerPrefix}${producerCount}`]: producer } as Computed;
}

function withComputed<Store extends object>(state: Store): Store {
  let current = state;
  for (const [key, producer] of Object.entries(state)) {
    if (key.startsWith(producerPrefix)) {
      current = { ...current, ...producer(current) };
    }
  }
  return current;
}

function areEqual(previous: readonly unknown[], next: readonly unknown[]) {
  return next.every((value, index) => Object.is(value, previous[index]));
}
