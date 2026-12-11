import type { StateCreator } from "zustand";

import {
  historyManager,
  redoCommand,
  undoCommand,
} from "../../core/history";
import type { GeometryState } from "./geometryStoreTypes";
import { createHistorySnapshot, getHistoryFlags } from "./geometryStoreUtils";

type HistoryActions = Pick<
  GeometryState,
  | "beginHistoryTransaction"
  | "cancelHistoryTransaction"
  | "commitHistoryTransaction"
  | "redo"
  | "undo"
>;

/**
 * Nested transactions: a template that runs several commands (triangle, then
 * its centres) must still be one undo step. Inner begin/commit pairs only
 * count depth; the outermost pair records the step.
 */
let transactionDepth = 0;

export const createHistoryStore: StateCreator<
  GeometryState,
  [],
  [],
  HistoryActions
> = (set, get) => ({
  beginHistoryTransaction: (kind, description) => {
    // A transaction left open elsewhere (no commit/cancel) must not swallow every later step.
    if (!historyManager.hasTransaction) {
      transactionDepth = 0;
    }

    transactionDepth += 1;

    if (transactionDepth > 1) {
      return;
    }

    historyManager.beginTransaction(kind, description, createHistorySnapshot(get()));
  },
  cancelHistoryTransaction: () => {
    if (transactionDepth > 1) {
      transactionDepth -= 1;
      return;
    }

    transactionDepth = 0;
    historyManager.cancelTransaction();
  },
  commitHistoryTransaction: () => {
    if (transactionDepth > 1) {
      transactionDepth -= 1;
      return;
    }

    transactionDepth = 0;
    historyManager.commitTransaction(createHistorySnapshot(get()));
    set((state) => ({
      ...getHistoryFlags(),
      historyVersion: state.historyVersion + 1,
    }));
  },
  redo: () => {
    const action = redoCommand(historyManager);

    if (!action) {
      return;
    }

    set((state) => ({
      ...getHistoryFlags(),
      hoveredObjectId: null,
      historyVersion: state.historyVersion + 1,
      lastError: null,
      objects: action.after.objects,
      selectedObjectIds: action.after.selectedObjectIds.filter(
        (objectId) => action.after.objects[objectId],
      ),
    }));
  },
  undo: () => {
    const action = undoCommand(historyManager);

    if (!action) {
      return;
    }

    set((state) => ({
      ...getHistoryFlags(),
      hoveredObjectId: null,
      historyVersion: state.historyVersion + 1,
      lastError: null,
      objects: action.before.objects,
      selectedObjectIds: action.before.selectedObjectIds.filter(
        (objectId) => action.before.objects[objectId],
      ),
    }));
  },
});

