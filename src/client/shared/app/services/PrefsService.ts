import { container } from "~/client/shared/container";
import type {
  AppServices,
  ServiceCreator,
  SetOwn,
} from "~/client/shared/stores/app";
import type { PrefsDTO } from "~/shared/contracts/http/prefs";
import { DEFAULT_PREFS } from "~/shared/contracts/http/prefs-cookie";
import { Locale, type Palette, Theme } from "~/shared/domain/prefs";

export type PrefsService = {
  prefs: PrefsDTO;
  isPrefsHydrated: boolean;
  hydratePrefs(prefs: PrefsDTO): void;
  toggleTheme(): Promise<void>;
  choosePalette(palette: Palette): Promise<void>;
  toggleLocale(): Promise<void>;
};

export const createPrefsService: ServiceCreator<PrefsService> = (set, get) => ({
  prefs: DEFAULT_PREFS,
  isPrefsHydrated: false,
  hydratePrefs(prefs) {
    const { isPrefsHydrated } = get();
    if (isPrefsHydrated) return;
    set({ prefs, isPrefsHydrated: true });
  },
  async toggleTheme() {
    const { prefs } = get();
    const theme = prefs.theme === Theme.Light ? Theme.Dark : Theme.Light;
    _savePrefs(set, get, { theme });
  },
  async choosePalette(palette) {
    _savePrefs(set, get, { palette });
  },
  async toggleLocale() {
    const { prefs } = get();
    const locale =
      prefs.locale === Locale.Portuguese ? Locale.English : Locale.Portuguese;
    _savePrefs(set, get, { locale });
  },
});

function _savePrefs(
  set: SetOwn<PrefsService>,
  get: () => AppServices,
  change: Partial<PrefsDTO>,
) {
  const { prefs: current } = get();
  const prefs = { ...current, ...change };
  container.get("IPrefsGateway").persistPrefs(prefs);
  set({ prefs });
}
