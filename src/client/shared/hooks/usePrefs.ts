import { useRouteContext } from "@tanstack/react-router";
import { useApp } from "~/client/shared/stores/app";
import type { PrefsDTO } from "~/shared/contracts/http/prefs";

export function usePrefs(): PrefsDTO {
  const routePrefs = useRouteContext({ strict: false });
  const storePrefs = useApp((state) => state.prefs);
  const isPrefsHydrated = useApp((state) => state.isPrefsHydrated);
  const isServer = typeof document === "undefined";
  if (!isServer && isPrefsHydrated) return storePrefs;
  if (routePrefs.locale && routePrefs.theme && routePrefs.palette) {
    return {
      locale: routePrefs.locale,
      theme: routePrefs.theme,
      palette: routePrefs.palette,
    };
  }
  return storePrefs;
}
