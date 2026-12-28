export const Locale = { Portuguese: "pt-BR", English: "en" } as const;
export type Locale = ValueOf<typeof Locale>;

export const Theme = { Light: "light", Dark: "dark" } as const;
export type Theme = ValueOf<typeof Theme>;

export const Palette = { Barro: "barro", Favo: "favo", Lila: "lila" } as const;
export type Palette = ValueOf<typeof Palette>;
