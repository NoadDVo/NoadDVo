export type TikzPanelCodeState = {
  readonly autoUpdate: boolean;
  readonly draftCode: string;
  readonly editable: boolean;
  readonly generatedCode: string;
  readonly manualEditsPending: boolean;
};

export function shouldFollowGeneratedTikz({
  autoUpdate,
  editable,
  manualEditsPending,
}: Pick<TikzPanelCodeState, "autoUpdate" | "editable" | "manualEditsPending">): boolean {
  return autoUpdate || !editable || !manualEditsPending;
}

export function getTikzPanelDisplayedCode(state: TikzPanelCodeState): string {
  return shouldFollowGeneratedTikz(state) ? state.generatedCode : state.draftCode;
}

export function getTikzPanelStatusText({
  autoUpdate,
  liveSyncEnabled,
  liveSyncStatus,
  manualEditsPending,
}: {
  readonly autoUpdate: boolean;
  readonly liveSyncEnabled: boolean;
  readonly liveSyncStatus: string;
  readonly manualEditsPending: boolean;
}): string {
  if (manualEditsPending) {
    return liveSyncEnabled ? `Có chỉnh sửa chưa áp dụng · đồng bộ ${liveSyncStatus}` : "Có chỉnh sửa chưa áp dụng";
  }

  if (autoUpdate) {
    return "Hình → TikZ";
  }

  return liveSyncEnabled ? `Đồng bộ ${liveSyncStatus}` : "Đồng bộ tắt";
}
