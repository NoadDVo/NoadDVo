import { CircleHelp } from "lucide-react";

import { useUiStore } from "../../../app/store/uiStore";
import { Button } from "../../../ui/primitives";

export function HelpGroup() {
  const setOpenDialog = useUiStore((state) => state.setOpenDialog);
  const openDialog = useUiStore((state) => state.openDialog);
  const activeTopBarMenu = useUiStore((state) => state.activeTopBarMenu);

  const isDisabled = activeTopBarMenu !== null || (openDialog !== null && openDialog !== "help");

  return (
    <Button
        className="max-sm:w-9 max-sm:px-0"
        aria-label="Trợ giúp"
      icon={<CircleHelp size={16} strokeWidth={2} />}
      onClick={() => setOpenDialog("help")}
      size="sm"
      variant="topbar"
      active={openDialog === "help"}
      disabled={isDisabled}
    >
      <span className="hidden lg:inline">Trợ giúp</span>
    </Button>
  );
}
