import { useEffect, useLayoutEffect, useMemo, useState } from "react";
import * as Lucide from "lucide-react";
import { useTranslation } from "react-i18next";
import {
  PublishedAgentPanels,
  type PublishedAgentPanelData,
} from "~/components/agent/published-agent-panels";
import { useTimeZone } from "~/hooks/use-time-zone";
import { formatShortDate } from "~/utils/format";
import { Button } from "~/components/ui/atoms/button";

export type ChatAgentSettingsProps = {
  open: boolean;
  onDismiss: () => void;
  panelInset: { top: number; right: number; bottom: number; left: number };
  agent: PublishedAgentPanelData;
  lastEditedAt: number;
  onEdit: () => void;
};

const FIGMA_BORDER_SUBTLE = "var(--border-subtle)";

export function ChatAgentSettings({
  open,
  onDismiss,
  panelInset,
  agent,
  lastEditedAt,
  onEdit,
}: ChatAgentSettingsProps) {
  const timeZone = useTimeZone();
  const { t } = useTranslation("common");
  const [sheetEntered, setSheetEntered] = useState(false);
  const [layoutWidth, setLayoutWidth] = useState(() =>
    typeof window !== "undefined" ? window.innerWidth : 1280,
  );

  useLayoutEffect(() => {
    if (!open) {
      setSheetEntered(false);
      return;
    }
    setSheetEntered(false);
    const id = requestAnimationFrame(() => {
      requestAnimationFrame(() => setSheetEntered(true));
    });
    return () => cancelAnimationFrame(id);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const update = () => setLayoutWidth(window.innerWidth);
    update();
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onDismiss();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
  }, [open, onDismiss]);

  const panelFrameStyle = useMemo(() => {
    const slidePx = sheetEntered ? 0 : 20;
    const inner = Math.max(0, layoutWidth - panelInset.left - panelInset.right);
    return {
      top: panelInset.top,
      right: panelInset.right,
      bottom: panelInset.bottom,
      left: "auto",
      width: inner,
      opacity: sheetEntered ? 1 : 0,
      transform: `translate3d(${slidePx}px, 0, 0)`,
      transition:
        "opacity 320ms cubic-bezier(0.16, 1, 0.3, 1), transform 320ms cubic-bezier(0.16, 1, 0.3, 1)",
    };
  }, [
    panelInset.top,
    panelInset.right,
    panelInset.bottom,
    panelInset.left,
    layoutWidth,
    sheetEntered,
  ]);

  if (!open) return null;

  const lastEditedLabel = formatShortDate(lastEditedAt, timeZone);

  return (
    <div
      // A side sheet beside the chat, not a modal: no scrim, the thread stays usable.
      role="dialog"
      aria-label={t("chat.agentSettings.title", { name: agent.name, defaultValue: "{{name}} settings" })}
      className="fixed z-[200] flex flex-col overflow-hidden rounded-[12px] border border-solid bg-[var(--bg-primary)] shadow-elevation-2 will-change-[transform,opacity]"
      style={{ ...panelFrameStyle, borderColor: FIGMA_BORDER_SUBTLE }}
    >
      <div
        className="relative flex h-[45px] min-h-[45px] w-full shrink-0 items-center justify-between gap-[16px] rounded-t-[12px] border-b border-solid bg-[var(--bg-secondary)] px-[17px] py-[8px] shadow-bevel-strong"
        style={{ borderBottomColor: FIGMA_BORDER_SUBTLE }}
      >
        <div className="flex min-w-0 flex-1 items-center gap-[16px]">
          <Button
            variant="outline"
            size="icon"
            onClick={onDismiss}
            className="shrink-0 border-[var(--border-subtle)] duration-fast active:bg-[var(--bg-secondary)]"
            aria-label={t("chat.agentSettings.close", "Close agent settings")}
          >
            <Lucide.X className="size-5 shrink-0" strokeWidth={2} aria-hidden />
          </Button>
          <p className="min-w-0 flex-1 text-body text-[var(--text-secondary)]">
            {t("chat.agentSettings.lastEdited", "Last edited:")}{" "}
            <span className="text-[var(--text-muted)]">{lastEditedLabel}</span>
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-[16px]">
          <Button
            variant="primary"
            onClick={onEdit}
            leftIcon={<Lucide.Pencil className="size-4" strokeWidth={2} aria-hidden />}
            className="h-auto cursor-pointer gap-1.5 px-3 py-2 text-body transition-[opacity,transform] ease-standard hover:bg-[var(--text-primary)] hover:opacity-95 active:scale-[0.98]"          >
            {t("common.edit", "Edit")}
          </Button>
        </div>
      </div>

      <PublishedAgentPanels agent={agent} />
    </div>
  );
}
