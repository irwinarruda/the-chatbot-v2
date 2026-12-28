import { create } from "zustand";
import { composeServices } from "~/client/libs/zustand/composeServices";
import { computed } from "~/client/libs/zustand/computed";
import type { AppServices, ServiceCreator } from "~/client/shared/stores/app";

export function createServiceStore(
  ...services: ServiceCreator<Partial<AppServices>>[]
) {
  return create<AppServices>()(
    computed(
      (...args) =>
        composeServices(
          ...services.map((createService) => createService(...args)),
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
