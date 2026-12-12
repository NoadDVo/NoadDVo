import { create } from "zustand";


/** Construction replay: show only the first `limit` steps (null = everything). */
type StepState = {
  readonly open: boolean;
  readonly limit: number | null;
  readonly playing: boolean;
  /** Full-screen presentation of the drawing (replaces the old "Các bước" tab). */
  readonly presenting: boolean;
  readonly setPresenting: (presenting: boolean) => void;
  readonly setOpen: (open: boolean) => void;
  readonly setLimit: (limit: number | null) => void;
  readonly setPlaying: (playing: boolean) => void;
};

export const useStepStore = create<StepState>((set) => ({
  limit: null,
  open: false,
  playing: false,
  presenting: false,
  setPresenting: (presenting) => set(presenting ? { presenting } : { limit: null, playing: false, presenting }),
  setLimit: (limit) => set({ limit }),
  setOpen: (open) => set(open ? { open } : { limit: null, open, playing: false }),
  setPlaying: (playing) => set({ playing }),
}));

/** Start presenting the drawing step by step. */
export function presentFigure(): void {
  useStepStore.getState().setPresenting(true);
}
