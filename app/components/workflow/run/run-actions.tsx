/**
 * Header action cluster for workflow Run mode - the overflow menu, the
 * failed-run Retry split, and the Stop/Run primary. It fills the same 48px
 * header slot the editor's `draftMenu` + `savePublishButtons` occupy in Build
 * mode, so the chrome (size-7 icon button, rounded-[10px] px-3 md buttons) is
 * deliberately copied from there rather than re-derived.
 *
 * PRESENTATIONAL ONLY: no fetches, no router, no clipboard, no Blob. Every
 * side effect arrives as a callback prop, which is what lets the editor route
 * and the published workflow page render the identical cluster and what keeps
 * the whole state matrix testable in jsdom.
 *
 * It renders a bare fragment - both hosts already supply a
 * `flex items-center gap-2` wrapper, and nesting another one would double the
 * gap on the header row.
 */

import type { ReactElement, ReactNode } from "react";
import {
  ChevronDown,
  Download,
  LinkIcon,
  MoreHorizontal,
  Play,
  RefreshCw,
  Square,
} from "lucide-react";

import { useTranslation } from "react-i18next";
import { Button } from "~/components/ui/atoms/button";
import { Menu, MenuContent, MenuItem, MenuTrigger } from "~/components/ui/molecules/menu";
import { isTerminalRunStatus } from "~/lib/workflow-view";
import type { WorkflowRunStatus } from "~/lib/workflows.mappers";
import { Tooltip } from "~/components/ui/molecules/tooltip";

export type RunActionsTarget = {
  runId: string;
  status: WorkflowRunStatus | null;
  /** Backend restricts run mutations to the run's creator; false disables Stop and Retry. */
  canMutate: boolean;
  /** False while the tab is still seeding, so there is nothing to serialize yet. */
  detailLoaded: boolean;
};

export type RunActionsProps = {
  /** Null when no run tab is open - the menu goes inert and the primary is a plain Run. */
  target: RunActionsTarget | null;
  /** A run mutation is already in flight; blocks Stop and Retry but never the read-only menu. */
  busy: boolean;
  onStop: (runId: string) => void;
  onRetry: (runId: string, mode: "resume" | "full") => void;
  onStartRun: () => void;
  startDisabled: boolean;
  startDisabledReason: string | null;
  onPublish?: () => void;
  publishDisabled?: boolean;
  publishDisabledReason?: string | null;
  onCopyLink: (runId: string) => void;
  onReconnect: (runId: string) => void;
  onDownload: (runId: string) => void;
  /** The host's drawer expand toggle, slotted between the overflow menu and the
   *  buttons so the cluster reads `… · expand · actions` exactly like Build
   *  mode's `… · expand · Save · Publish`. Omitted once the drawer is open,
   *  since the drawer carries its own collapse chevron. */
  panelToggle?: ReactNode;
};

/** Disabled menu items must still read as items (a11y) but stop looking clickable. */
const DISABLED_ITEM = "data-[disabled]:cursor-not-allowed data-[disabled]:opacity-50";

export function RunActions({
  target,
  busy,
  onStop,
  onRetry,
  onStartRun,
  startDisabled,
  startDisabledReason,
  onPublish,
  publishDisabled,
  publishDisabledReason,
  onCopyLink,
  onReconnect,
  onDownload,
  panelToggle,
}: RunActionsProps): ReactElement {
  // Reading a run is not a mutation, so the menu only cares that a run exists
  // (plus a loaded detail for the JSON serializer).
  const { t } = useTranslation("common");
  const noTarget = target == null;

  // "Live" = the backend can still act on it. Terminality is owned by
  // workflow-view so the header can never drift from the chip/status mapping.
  const isLive = target != null && target.status != null && !isTerminalRunStatus(target.status);
  const ownerBlocked = target != null && !target.canMutate;
  const ownerOnlyStop = t("workflow.run.ownerOnlyStop", "Only the person who started this run can stop it.");
  const ownerOnlyRetry = t("workflow.run.ownerOnlyRetry", "Only the person who started this run can re-run it.");
  const busyReason = t("workflow.run.busyReason", "A run action is already in progress.");

  return (
    <>
      <Menu>
        <MenuTrigger asChild>
          <Button
            variant="secondary"
            size="icon"
            aria-label={t("workflow.run.options", "Run options")}
            className="size-7 rounded-[8px] text-[var(--text-muted)] duration-fast ease-out hover:text-[var(--text-primary)] active:scale-[0.96] active:bg-transparent"
          >
            <MoreHorizontal className="size-4" strokeWidth={2} aria-hidden />
          </Button>
        </MenuTrigger>
        <MenuContent align="end">
          <MenuItem
            icon={<LinkIcon aria-hidden />}
            disabled={noTarget}
            className={DISABLED_ITEM}
            onSelect={() => {
              if (target != null) onCopyLink(target.runId);
            }}
          >
            {t("workflow.run.copyLink", "Copy link to this run")}
          </MenuItem>
          <MenuItem
            icon={<RefreshCw strokeWidth={2} aria-hidden />}
            disabled={noTarget}
            className={DISABLED_ITEM}
            onSelect={() => {
              if (target != null) onReconnect(target.runId);
            }}
          >
            {t("workflow.run.reconnect", "Reconnect")}
          </MenuItem>
          <Tooltip
            side="left"
            label={target != null && !target.detailLoaded ? t("workflow.run.detailsLoading", "Run details are still loading.") : undefined}
          >
            <MenuItem
              icon={<Download strokeWidth={2} aria-hidden />}
              disabled={noTarget || !target.detailLoaded}
              className={DISABLED_ITEM}
              onSelect={() => {
                if (target != null && target.detailLoaded) onDownload(target.runId);
              }}
            >
              {t("workflow.run.downloadJson", "Download run JSON")}
            </MenuItem>
          </Tooltip>
        </MenuContent>
      </Menu>

      {panelToggle}

      {target?.status != null && isTerminalRunStatus(target.status) ? (
        <Menu>
          <Tooltip label={ownerBlocked ? ownerOnlyRetry : busy ? busyReason : undefined}>
            <MenuTrigger asChild>
              <Button
                variant="outline"
                size="md"
                disabled={busy || !target.canMutate}
                className="rounded-[10px] px-3"
                rightIcon={<ChevronDown className="size-4" strokeWidth={2} aria-hidden />}
              >
                {t("workflow.run.retry", "Retry")}
              </Button>
            </MenuTrigger>
          </Tooltip>
          <MenuContent align="end">
            {target.status !== "succeeded" ? (
              <MenuItem onSelect={() => onRetry(target.runId, "resume")}>
                {target.status === "failed"
                  ? t("workflow.run.resumeFromFailed", "Resume from failed step")
                  : t("workflow.run.resumeWhereStopped", "Resume where it stopped")}
              </MenuItem>
            ) : null}
            <MenuItem onSelect={() => onRetry(target.runId, "full")}>
              {t("workflow.run.restartFromBeginning", "Restart from beginning")}
            </MenuItem>
          </MenuContent>
        </Menu>
      ) : null}

      {isLive ? (
        <Tooltip label={ownerBlocked ? ownerOnlyStop : busy ? busyReason : undefined}>
          <Button
            variant="primary"
            size="md"
            disabled={busy || !target.canMutate}
            className="rounded-[10px] px-3"
            leftIcon={<Square className="size-3.5 fill-current" strokeWidth={2} aria-hidden />}
            onClick={() => onStop(target.runId)}
          >
            {t("workflow.run.stop", "Stop")}
          </Button>
        </Tooltip>
      ) : onPublish ? (
        <Tooltip label={publishDisabledReason ?? undefined}>
          <Button
            variant="primary"
            size="md"
            disabled={publishDisabled}
            className="rounded-[10px] px-3"
            onClick={onPublish}
          >
            {t("common.publish", "Publish")}
          </Button>
        </Tooltip>
      ) : (
        <Tooltip label={startDisabledReason ?? undefined}>
          <Button
            variant="primary"
            size="md"
            disabled={startDisabled}
            className="rounded-[10px] px-3"
            leftIcon={<Play className="size-4" strokeWidth={2} aria-hidden />}
            onClick={onStartRun}
          >
            {t("workflow.run.run", "Run")}
          </Button>
        </Tooltip>
      )}
    </>
  );
}
