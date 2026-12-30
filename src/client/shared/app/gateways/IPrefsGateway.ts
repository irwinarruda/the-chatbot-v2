import type { PrefsDTO } from "~/shared/contracts/http/prefs";

export type IPrefsGateway = {
  persistPrefs(prefs: PrefsDTO): void;
};
