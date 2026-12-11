/**
 * Application themes. A theme is a colour palette (CSS variables in tokens.css,
 * selected with `data-app-theme` on <html>) plus a shape:
 *   brutal - thick black borders, square corners, hard offset shadows
 *   soft   - hairline borders, rounded corners, no offset shadows
 * Adding a theme = one entry here + one CSS block in tokens.css.
 */
export type ThemeShape = "brutal" | "soft";

export type AppThemeDefinition = {
  readonly id: string;
  readonly label: string;
  readonly description: string;
  readonly shape: ThemeShape;
  readonly dark: boolean;
  /** Preview swatches: background, surface, primary, text. */
  readonly swatches: readonly [string, string, string, string];
};

export const APP_THEMES = [
  {
    dark: false,
    description: "Giấy kem, thanh vàng, nút cam, viền đen, chữ máy đánh chữ",
    id: "brutal-paper",
    label: "Retro Paper",
    shape: "brutal",
    swatches: ["#FCEBD2", "#FDF1DE", "#F47A2F", "#F9DE3C"],
  },
  {
    dark: false,
    description: "Thẻ trắng bo tròn, tím oải hương và xanh chanh, nút đen",
    id: "soft-studio",
    label: "Soft Studio",
    shape: "soft",
    swatches: ["#EDEDF0", "#FFFFFF", "#B7A3F5", "#DDF2C7"],
  },
  {
    dark: false,
    description: "Xanh xám dịu, thẻ xanh navy, bo góc lớn, thân thiện",
    id: "dusty-blue",
    label: "Dusty Blue",
    shape: "soft",
    swatches: ["#C8D9EA", "#EEF2F6", "#33415C", "#A9C3DD"],
  },
  {
    dark: false,
    description: "Be ấm như kính mờ, chữ đen biên tập, điểm nhấn cam",
    id: "mind-palace",
    label: "Mind Palace",
    shape: "soft",
    swatches: ["#D8D1C4", "#EFEDE6", "#E8541E", "#141414"],
  },
] as const satisfies readonly AppThemeDefinition[];

export type AppTheme = (typeof APP_THEMES)[number]["id"];

export const DEFAULT_APP_THEME: AppTheme = "brutal-paper";

/** Ids saved by earlier versions, mapped to the closest current theme. */
const LEGACY_THEME_IDS: Record<string, AppTheme> = {
  "blueprint": "dusty-blue",
  "brutal-mint": "brutal-paper",
  "chalkboard": "mind-palace",
  "classic-light": "soft-studio",
  "high-contrast": "brutal-paper",
  "sepia-paper": "mind-palace",
  "tactical-dark": "dusty-blue",
  theme1: "brutal-paper",
  theme2: "dusty-blue",
};

export function isAppTheme(value: unknown): value is AppTheme {
  return typeof value === "string" && APP_THEMES.some((theme) => theme.id === value);
}

/** Accepts current ids and the old "theme1"/"theme2" values stored by earlier versions. */
export function normalizeAppTheme(value: unknown): AppTheme {
  if (isAppTheme(value)) {
    return value;
  }

  return typeof value === "string" ? LEGACY_THEME_IDS[value] ?? DEFAULT_APP_THEME : DEFAULT_APP_THEME;
}

export function getAppTheme(id: AppTheme): AppThemeDefinition {
  return APP_THEMES.find((theme) => theme.id === id) ?? APP_THEMES[0];
}

/** Apply a theme to the document root (CSS variables + colour scheme). */
export function applyAppTheme(id: AppTheme): void {
  if (typeof document === "undefined") {
    return;
  }

  const theme = getAppTheme(id);
  const root = document.documentElement;
  root.dataset.appTheme = theme.id;
  root.dataset.themeShape = theme.shape;
  root.style.colorScheme = theme.dark ? "dark" : "light";
}
