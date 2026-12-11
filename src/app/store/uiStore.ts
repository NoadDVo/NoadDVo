import { create } from "zustand";

import type { TikzMode } from "../../core/tikz";

export type ThemeMode = "dark-arctic" | "dark" | "light" | "system";
export type ResolvedThemeMode = Exclude<ThemeMode, "system">;
import { applyAppTheme, getAppTheme, normalizeAppTheme, type AppTheme } from "../../design/themes";

export type { AppTheme } from "../../design/themes";

/** The chosen theme is remembered across reloads (earlier versions saved it but never read it back). */
function readStoredAppTheme(): AppTheme {
  if (typeof window === "undefined") {
    return normalizeAppTheme(null);
  }

  try {
    return normalizeAppTheme(window.localStorage.getItem("ndv.appTheme"));
  } catch {
    return normalizeAppTheme(null);
  }
}
type SidebarPanel = "tools" | "layers" | "history" | "settings";
type DialogId = "settings" | "export" | "help" | null;
type KeyboardModeHint = "pan" | "snap-off" | "constraint" | null;

type UIState = {
  readonly appTheme: AppTheme;
  readonly theme: ThemeMode;
  readonly activeSidebar: SidebarPanel;
  readonly openDialog: DialogId;
  readonly commandPaletteOpen: boolean;
  readonly hoveredToolId: string | null;
  readonly keyboardModeHint: KeyboardModeHint;
  readonly tikzMode: TikzMode;
  /** Tab shown in the right-hand side panel. */
  readonly sideTab: "properties" | "objects" | "steps";
  readonly setSideTab: (tab: "properties" | "objects" | "steps") => void;
  /** Generated TikZ panel collapsed to a thin bar (remembered). */
  readonly tikzCollapsed: boolean;
  readonly setTikzCollapsed: (collapsed: boolean) => void;
  readonly inspectorLocked: boolean;
  readonly lockedObjectId: string | null;
  readonly isLeftPanelOpen: boolean;
  readonly isRightPanelOpen: boolean;
  readonly activeTopBarMenu: "project" | "export" | null;
  readonly setAppTheme: (theme: AppTheme) => void;
  readonly setTheme: (theme: ThemeMode) => void;
  readonly setActiveSidebar: (sidebar: SidebarPanel) => void;
  readonly setOpenDialog: (dialog: DialogId) => void;
  readonly setCommandPaletteOpen: (open: boolean) => void;
  readonly setHoveredToolId: (toolId: string | null) => void;
  readonly setKeyboardModeHint: (hint: KeyboardModeHint) => void;
  readonly setTikzMode: (mode: TikzMode) => void;
  readonly setInspectorLocked: (locked: boolean) => void;
  readonly setLockedObjectId: (id: string | null) => void;
  readonly toggleLeftPanel: () => void;
  readonly toggleRightPanel: () => void;
  readonly setRightPanelOpen: (open: boolean) => void;
  readonly setActiveTopBarMenu: (menu: "project" | "export" | null) => void;
  readonly resetUi: () => void;
};

const DEFAULT_UI_STATE = {
  activeSidebar: "tools",
  appTheme: readStoredAppTheme(),
  commandPaletteOpen: false,
  hoveredToolId: null,
  keyboardModeHint: null,
  openDialog: null,
  theme: "dark-arctic",
  tikzMode: "academic",
  sideTab: "properties" as const,
  tikzCollapsed: readTikzCollapsed(),
  inspectorLocked: false,
  lockedObjectId: null,
  isLeftPanelOpen: true,
  isRightPanelOpen: !isSmallScreen(),
  activeTopBarMenu: null,
} satisfies Pick<
  UIState,
  | "activeSidebar"
  | "appTheme"
  | "commandPaletteOpen"
  | "hoveredToolId"
  | "keyboardModeHint"
  | "openDialog"
  | "theme"
  | "tikzMode"
  | "sideTab"
  | "tikzCollapsed"
  | "inspectorLocked"
  | "lockedObjectId"
  | "isLeftPanelOpen"
  | "isRightPanelOpen"
  | "activeTopBarMenu"
>;

function readStoredTheme(): ThemeMode {
  if (typeof window === "undefined") {
    return DEFAULT_UI_STATE.theme;
  }

  const stored = window.localStorage.getItem("ndv.theme");

  return stored === "dark-arctic" || stored === "dark" || stored === "light" || stored === "system"
    ? stored
    : DEFAULT_UI_STATE.theme;
}

export function resolveThemeMode(
  theme: ThemeMode,
  systemPrefersLight: boolean,
): ResolvedThemeMode {
  return theme === "system" ? (systemPrefersLight ? "light" : "dark") : theme;
}

export const useUiStore = create<UIState>((set) => ({
  ...DEFAULT_UI_STATE,
  theme: readStoredTheme(),
  setAppTheme: (value) => {
    const appTheme = normalizeAppTheme(value);

    applyAppTheme(appTheme);
    set({ appTheme });

    if (typeof window !== "undefined") {
      try {
        window.localStorage.setItem("ndv.appTheme", appTheme);
      } catch {
        // Storage can be unavailable (private mode); the theme still applies.
      }
    }
  },
  setTheme: (theme) => {
    if (typeof window !== "undefined") {
      window.localStorage.setItem("ndv.theme", theme);
    }

    set({ theme });
  },
  setActiveSidebar: (activeSidebar) => {
    set({ activeSidebar });
  },
  setOpenDialog: (openDialog) => {
    set({ openDialog });
  },

  setCommandPaletteOpen: (commandPaletteOpen) => {
    set({ commandPaletteOpen });
  },
  setHoveredToolId: (hoveredToolId) => {
    set({ hoveredToolId });
  },
  setKeyboardModeHint: (keyboardModeHint) => {
    set({ keyboardModeHint });
  },
  setSideTab: (sideTab) => set({ sideTab }),
  setTikzCollapsed: (tikzCollapsed) => {
    try {
      localStorage.setItem("ndv.tikzCollapsed", tikzCollapsed ? "1" : "0");
    } catch {
      // storage unavailable
    }
    set({ tikzCollapsed });
  },
  setTikzMode: (tikzMode) => {
    set({ tikzMode });
  },
  setInspectorLocked: (inspectorLocked) => {
    set({ inspectorLocked });
  },
  setLockedObjectId: (lockedObjectId) => {
    set({ lockedObjectId });
  },
  toggleLeftPanel: () => {
    set((state) => ({ isLeftPanelOpen: !state.isLeftPanelOpen }));
  },
  toggleRightPanel: () => {
    set((state) => ({ isRightPanelOpen: !state.isRightPanelOpen }));
  },
  setRightPanelOpen: (isRightPanelOpen) => {
    set({ isRightPanelOpen });
  },
  setActiveTopBarMenu: (activeTopBarMenu) => {
    set({ activeTopBarMenu });
  },
  resetUi: () => {
    set(DEFAULT_UI_STATE);
  },
}));

applyAppTheme(useUiStore.getState().appTheme);

/** true for themes with thick borders / square corners / offset shadows. */
export function useIsBrutalTheme(): boolean {
  return useUiStore((state) => getAppTheme(state.appTheme).shape === "brutal");
}

function isSmallScreen(): boolean {
  return typeof window !== "undefined" && typeof window.matchMedia === "function" && window.matchMedia("(max-width: 1023.98px)").matches;
}

function readTikzCollapsed(): boolean {
  try {
    const stored = globalThis.localStorage?.getItem("ndv.tikzCollapsed");
    // Phones and tablets start with the TikZ panel folded, to leave room for the drawing.
    return stored === null || stored === undefined ? isSmallScreen() : stored === "1";
  } catch {
    return false;
  }
}
