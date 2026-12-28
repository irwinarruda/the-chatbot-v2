import type { PrefsDTO } from "~/shared/contracts/http/prefs";

export interface IPrefsGateway {
  persistPrefs(prefs: PrefsDTO): void;
}
