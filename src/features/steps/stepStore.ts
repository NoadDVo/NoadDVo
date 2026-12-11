import { create } from "zustand";

import { useUiStore } from "../../app/store/uiStore";

/** Construction replay: show only the first `limit` steps (null = everything). */
type StepState = {
  readonly open: boolean;
  readonly limit: number | null;
  readonly playing: boolean;
  readonly setOpen: (open: boolean) => void;
  readonly setLimit: (limit: number | null) => void;
  readonly setPlaying: (playing: boolean) => void;
};

export const useStepStore = create<StepState>((set) => ({
  limit: null,
  open: false,
  playing: false,
  setLimit: (limit) => set({ limit }),
  setOpen: (open) => set(open ? { open } : { limit: null, open, playing: false }),
  setPlaying: (playing) => set({ playing }),
}));

/** Show the construction steps tab (opening the side panel if hidden). */
export function showStepsTab(): void {
  const ui = useUiStore.getState();
  if (!ui.isRightPanelOpen) ui.toggleRightPanel();
  ui.setSideTab("steps");
}
