import type { PrefsDTO } from "~/shared/contracts/http/prefs";
import { Locale } from "~/shared/domain/prefs";
import en from "./en.json";
import ptBR from "./pt-BR.json";

export type Dictionary = typeof en;

const dictionaries: Record<Locale, Dictionary> = {
  en,
  "pt-BR": ptBR,
};

const DEFAULT_LOCALE: Locale = "pt-BR";

export function getDictionary(locale: Locale = DEFAULT_LOCALE): Dictionary {
  return dictionaries[locale] ?? dictionaries.en;
}

export function getRouteDictionary(match: { context: unknown }): Dictionary {
  return getDictionary((match.context as Partial<PrefsDTO>).locale);
}

export function getIntlLocale(locale: Locale) {
  return locale === Locale.Portuguese ? "pt-BR" : "en-US";
}
