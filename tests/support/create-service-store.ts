import { create } from "zustand";
import { composeServices } from "~/client/libs/zustand/composeServices";
import { computed } from "~/client/libs/zustand/computed";
import type { AppServices, ServiceCreator } from "~/client/shared/stores/app";

export function createServiceStore(
  ...services: ServiceCreator<Partial<AppServices>>[]
) {
  return create<AppServices>()(
    computed(
      (set, get) =>
        composeServices(
          ...services.map((createService) => createService(set, get)),
        ) as AppServices,
    ),
  );
}

export function createResetsBesidesChat() {
  return {
    resetRecording() {},
    resetNotes() {},
    resetKanban() {},
    resetTodos() {},
    resetCashFlow() {},
    resetMonthlyExpenses() {},
    resetArtifacts() {},
    resetConnectedApps() {},
  };
}
