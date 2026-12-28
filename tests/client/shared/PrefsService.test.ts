import { describe, expect, test, vi } from "vitest";
import type { IPrefsGateway } from "~/client/shared/app/gateways/IPrefsGateway";
import { createPrefsService } from "~/client/shared/app/services/PrefsService";
import { container } from "~/client/shared/container";
import { createServiceStore } from "~/tests/support/create-service-store";

describe("PrefsService", () => {
  test("saves the chosen palette with the rest of the prefs", async () => {
    const gateway = { persistPrefs: vi.fn<IPrefsGateway["persistPrefs"]>() };
    container.register("IPrefsGateway", gateway);
    const store = createServiceStore(createPrefsService);
    store
      .getState()
      .hydratePrefs({ locale: "en", theme: "light", palette: "barro" });

    await store.getState().choosePalette("lila");

    expect(store.getState().prefs).toEqual({
      locale: "en",
      theme: "light",
      palette: "lila",
    });
    expect(gateway.persistPrefs).toHaveBeenLastCalledWith({
      locale: "en",
      theme: "light",
      palette: "lila",
    });

    await store.getState().choosePalette("favo");

    expect(store.getState().prefs.palette).toBe("favo");
    expect(gateway.persistPrefs).toHaveBeenLastCalledWith({
      locale: "en",
      theme: "light",
      palette: "favo",
    });
  });
});
