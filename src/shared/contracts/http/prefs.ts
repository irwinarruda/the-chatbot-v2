import { z } from "zod";
import { Locale, Palette, Theme } from "~/shared/domain/prefs";

export const PrefsDTO = z.object({
  locale: z.enum(Locale),
  theme: z.enum(Theme),
  palette: z.enum(Palette).default(Palette.Barro),
});
export type PrefsDTO = z.infer<typeof PrefsDTO>;
