import { useState } from "react";
import * as Lucide from "lucide-react";
import { useTranslation } from "react-i18next";

import type { AgentDraft, AgentVersion, AgentPageState } from "./agent-builder-shell";
import { Button } from "~/components/ui/atoms/button";

const DRAFT_PEEK_CAP = 3;

function initialsFor(label: string): string {
  const parts = label
    .replace(/@.*$/, "")
    .split(/[\s.@_-]+/)
    .filter(Boolean);
  if (parts.length === 0) return "•";
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return (parts[0]![0]! + parts[parts.length - 1]![0]!).toUpperCase();
}

function VisibilityChip({ visibility }: { visibility: AgentDraft["visibility"] }) {
  const label = visibility === "personal" ? "Personal" : visibility === "team" ? "Team" : "Org";
  return (
    <span className="inline-flex shrink-0 items-center rounded-md shadow-elevation-0 bg-[var(--bg-tertiary)] px-[8px] py-[4px] text-caption font-medium leading-none text-[var(--text-secondary)]">
      {label}
    </span>
  );
}

function DraftRow({ draft }: { draft: AgentDraft }) {
  return (
    <div className="block w-full rounded-[10px] border border-solid border-[var(--border-subtle)] bg-[var(--bg-primary)] px-3 py-2 text-left">
      <div className="flex items-center justify-between gap-2">
        <span className="flex min-w-0 items-center gap-1.5">
          <Lucide.Circle className="size-2.5 shrink-0 text-[var(--text-disabled)]" strokeWidth={2.5} aria-hidden />
          <span className="truncate text-small font-medium text-[var(--text-primary)]">{draft.name}</span>
        </span>
        {draft.visibility !== "personal" ? <VisibilityChip visibility={draft.visibility} /> : null}
      </div>
      <p className="mt-1 truncate pl-4 text-[11px] text-[var(--text-disabled)]">
        based on v{draft.basedOnVersion} · {draft.editedLabel}
      </p>
    </div>
  );
}

function SectionLabel({ children, count }: { children: React.ReactNode; count?: number }) {
  return (
    <div className="flex items-center justify-between px-1">
      <span className="text-[11px] font-semibold uppercase tracking-wide text-[var(--text-secondary)]">
        {children}
      </span>
      {count != null ? (
        <span className="text-[11px] font-medium tabular-nums text-[var(--text-disabled)]">({count})</span>
      ) : null}
    </div>
  );
}

export interface AgentVersionRailProps {
  versions: AgentVersion[];
  drafts: AgentDraft[];
  pageState: AgentPageState;
  selectedVersion: number | null;
  onSelectVersion: (n: number | null) => void;
  onEdit: (versionNumber: number) => void;
}

export function AgentVersionRail({
  versions,
  drafts,
  pageState,
  selectedVersion,
  onSelectVersion,
  onEdit,
}: AgentVersionRailProps) {
  // Draft editor: other people's drafts are collapsed behind a single line by default.
  const { t } = useTranslation("common");
  const [othersOpen, setOthersOpen] = useState(false);

  const isDraftEditor = pageState === "draft-editor";
  const head = versions.find((v) => v.current) ?? versions[0];
  const pastVersions = versions.filter((v) => v !== head);

  const myDrafts = drafts.filter((d) => d.mine);
  const otherDrafts = drafts.filter((d) => !d.mine);

  const peekDrafts = drafts.slice(0, DRAFT_PEEK_CAP);
  const peekOverflow = Math.max(0, drafts.length - peekDrafts.length);

  return (
    <div className="flex flex-col overflow-hidden">
      <div className="flex shrink-0 items-center px-4 py-2">
        <span className="text-[11px] font-semibold uppercase tracking-wide text-[var(--text-secondary)]">
          {t("agent.versionHistory", "Version history")}
        </span>
      </div>

      <div className="max-h-[240px] space-y-3 overflow-y-auto px-2 pb-3">
        {/* ── Draft editor: your draft pinned active up top ── */}
        {isDraftEditor && myDrafts.length > 0 ? (
          <div className="space-y-1.5">
            <SectionLabel>{t("agent.yourDraftEditing", "Your draft · editing")}</SectionLabel>
            {myDrafts.map((draft) => (
              <div
                key={draft.id}
                className="block w-full rounded-[10px] border border-solid border-[var(--border-default)] bg-[var(--bg-tertiary)] px-3 py-2 text-left"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="flex min-w-0 items-center gap-1.5">
                    <Lucide.Circle className="size-2.5 shrink-0 fill-current text-[var(--text-primary)]" strokeWidth={2.5} aria-hidden />
                    <span className="truncate text-small font-semibold text-[var(--text-primary)]">{draft.name}</span>
                  </span>
                  <span className="inline-flex shrink-0 items-center rounded-md shadow-elevation-0 bg-[var(--accent-yellow-tint)] px-[8px] py-[4px] text-caption font-medium leading-none text-[var(--accent-dark-yellow)]">
                    {draft.editedLabel.toLowerCase().includes("new") ? "New" : "Draft"}
                  </span>
                </div>
                <p className="mt-1 truncate pl-4 text-[11px] text-[var(--text-disabled)]">
                  based on v{draft.basedOnVersion} · {draft.editedLabel}
                </p>
              </div>
            ))}
          </div>
        ) : null}

        {!isDraftEditor && drafts.length > 0 ? (
          <div className="space-y-1.5">
            <SectionLabel count={drafts.length}>{t("agent.draftsInProgress", "Drafts · in progress")}</SectionLabel>
            {peekDrafts.map((draft) => (
              <DraftRow key={draft.id} draft={draft} />
            ))}
            {peekOverflow > 0 ? (
              <p className="px-1 text-[11px] font-medium text-[var(--text-muted)]">
                … +{peekOverflow} more → Drafts tab
              </p>
            ) : null}
          </div>
        ) : null}

        {(isDraftEditor && myDrafts.length > 0) || (!isDraftEditor && drafts.length > 0) ? (
          <div className="h-px bg-[var(--bg-tertiary)]" />
        ) : null}

        <div className="space-y-1.5">
          <SectionLabel>{t("agent.publishedVersionLadder", "Published · version ladder")}</SectionLabel>

          {head ? (
            <button
              type="button"
              onClick={() => onSelectVersion(null)}
              className={`block w-full rounded-[10px] border border-solid px-3 py-2.5 text-left transition-colors duration-base ease-standard focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)] ${
                selectedVersion == null
                  ? "border-[var(--border-default)] bg-[var(--bg-tertiary)]"
                  : "border-[var(--border-subtle)] bg-[var(--bg-primary)] hover:bg-[var(--bg-tertiary)]"
              }`}
              aria-current={selectedVersion == null ? "true" : undefined}
              aria-label={`Current version v${head.n}`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-baseline gap-1.5">
                  <span className="text-small font-semibold text-[var(--text-primary)]">v{head.n}</span>
                  <span className="text-small font-medium text-[var(--text-secondary)]">{t("agent.currentVersion", "Current version")}</span>
                </span>
                <span className="inline-flex shrink-0 items-center rounded-md shadow-elevation-0 bg-[var(--accent-green-tint)] px-[8px] py-[4px] text-caption font-medium leading-none text-[var(--accent-dark-green)]">
                  {t("agent.current", "Current")}
                </span>
              </div>
              <p className="mt-1.5 flex items-center gap-1.5">
                <span className="inline-flex size-4 shrink-0 items-center justify-center rounded-full bg-[var(--bg-tertiary)] text-[8px] font-semibold text-[var(--text-secondary)]">
                  {initialsFor(head.author)}
                </span>
                <span className="truncate text-[11px] text-[var(--text-disabled)]">{head.date}</span>
              </p>
            </button>
          ) : null}

          {pastVersions.map((v) => {
            const active = selectedVersion === v.n;
            return (
              <div
                key={v.id}
                className={`group block w-full rounded-[10px] border border-solid px-3 py-2 text-left transition-colors duration-base ease-standard ${
                  active
                    ? "border-[var(--border-default)] bg-[var(--bg-tertiary)]"
                    : "border-[var(--border-subtle)] bg-[var(--bg-primary)] hover:bg-[var(--bg-tertiary)]"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => onSelectVersion(active ? null : v.n)}
                    className="flex min-w-0 flex-1 items-center gap-1.5 text-left focus:outline-none focus-visible:underline"
                    aria-pressed={active}
                    aria-label={`Select version v${v.n}`}
                  >
                    <span className="text-small font-semibold text-[var(--text-primary)]">v{v.n}</span>
                  </button>
                  <span
                    className={`flex shrink-0 items-center gap-1 transition-opacity duration-base ease-standard ${
                      active ? "opacity-100" : "opacity-0 group-hover:opacity-100 focus-within:opacity-100"
                    }`}
                  >
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => onEdit(v.n)}
                      className="h-auto gap-1 rounded-[6px] px-1.5 py-0.5 text-[11px] text-[var(--text-disabled)] ease-standard hover:bg-[var(--bg-primary)] hover:text-[var(--text-primary)] active:bg-[var(--bg-primary)]"
                      aria-label={`Edit v${v.n} - creates a draft from this version`}
                    >
                      <Lucide.Pencil className="size-3" strokeWidth={2} aria-hidden /> Edit
                    </Button>
                  </span>
                </div>
                <p className="mt-0.5 text-small text-[var(--text-secondary)]">{v.date}</p>
                <p className="mt-1 flex items-center gap-1.5">
                  <span className="inline-flex size-4 shrink-0 items-center justify-center rounded-full bg-[var(--bg-tertiary)] text-[8px] font-semibold text-[var(--text-secondary)]">
                    {initialsFor(v.author)}
                  </span>
                  <span className="truncate text-[11px] text-[var(--text-disabled)]">{v.author}</span>
                </p>
              </div>
            );
          })}
        </div>

        {/* ── Draft editor: everyone else's drafts collapsed, de-emphasized ── */}
        {isDraftEditor && otherDrafts.length > 0 ? (
          <>
            <div className="h-px bg-[var(--bg-tertiary)]" />
            <div className="space-y-1.5">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setOthersOpen((v) => !v)}
                className="h-auto w-full justify-start gap-1.5 rounded-[8px] px-1 py-1 text-[var(--text-muted)] ease-standard hover:bg-transparent hover:text-[var(--text-primary)] active:bg-transparent"
                aria-expanded={othersOpen}
              >
                <Lucide.ChevronDown
                  className={`size-3.5 shrink-0 transition-transform duration-base ease-standard ${othersOpen ? "" : "-rotate-90"}`}
                  strokeWidth={2}
                  aria-hidden
                />
                {otherDrafts.length} other {otherDrafts.length === 1 ? "draft" : "drafts"}
              </Button>
              {othersOpen ? (
                <div className="space-y-1.5">
                  {otherDrafts.map((draft) => (
                    <DraftRow key={draft.id} draft={draft} />
                  ))}
                </div>
              ) : null}
            </div>
          </>
        ) : null}
      </div>
    </div>
  );
}
