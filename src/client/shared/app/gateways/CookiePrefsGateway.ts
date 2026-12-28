import type { IPrefsGateway } from "~/client/shared/app/gateways/IPrefsGateway";
import type { PrefsDTO } from "~/shared/contracts/http/prefs";
import { PREFS_COOKIE_NAME } from "~/shared/contracts/http/prefs-cookie";

const PREFS_COOKIE_MAX_AGE_SECONDS = 31536000;

export class CookiePrefsGateway implements IPrefsGateway {
  persistPrefs(prefs: PrefsDTO): void {
    if (typeof document === "undefined") return;
    document.documentElement.lang = prefs.locale;
    document.documentElement.dataset.theme = prefs.theme;
    document.documentElement.dataset.palette = prefs.palette;
    const value = encodeURIComponent(JSON.stringify(prefs));
    // biome-ignore lint/suspicious/noDocumentCookie: the server reads the preferences before the first paint
    document.cookie = `${PREFS_COOKIE_NAME}=${value};path=/;max-age=${PREFS_COOKIE_MAX_AGE_SECONDS};SameSite=Lax`;
  }
}
