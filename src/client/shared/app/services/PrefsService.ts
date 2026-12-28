import { container } from "~/client/shared/container";
import type { ServiceCreator } from "~/client/shared/stores/app";
import type { PrefsDTO } from "~/shared/contracts/http/prefs";
import { DEFAULT_PREFS } from "~/shared/contracts/http/prefs-cookie";
import { Locale, type Palette, Theme } from "~/shared/domain/prefs";

export type PrefsService = {
  prefs: PrefsDTO;
  isPrefsHydrated: boolean;
  hydratePrefs: (prefs: PrefsDTO) => void;
  toggleTheme: () => Promise<void>;
  choosePalette: (palette: Palette) => Promise<void>;
  toggleLocale: () => Promise<void>;
};

export const createPrefsService: ServiceCreator<PrefsService> = (set, get) => {
  function savePrefs(change: Partial<PrefsDTO>) {
    const prefs = { ...get().prefs, ...change };
    container.get("IPrefsGateway").persistPrefs(prefs);
    set({ prefs });
  }
  return {
    prefs: DEFAULT_PREFS,
    isPrefsHydrated: false,
    hydratePrefs(prefs) {
      const { isPrefsHydrated } = get();
      if (isPrefsHydrated) return;
      set({ prefs, isPrefsHydrated: true });
    },
    async toggleTheme() {
      const { prefs } = get();
      savePrefs({
        theme: prefs.theme === Theme.Light ? Theme.Dark : Theme.Light,
      });
    },
    async choosePalette(palette) {
      savePrefs({ palette });
    },
    async toggleLocale() {
      const { prefs } = get();
      savePrefs({
        locale:
          prefs.locale === Locale.Portuguese
            ? Locale.English
            : Locale.Portuguese,
      });
    },
  };
};
