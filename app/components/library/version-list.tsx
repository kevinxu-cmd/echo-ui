import { forwardRef, type ComponentPropsWithoutRef, type ReactElement, type ReactNode } from "react";
import { GitBranch } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";

import { ProviderIcon } from "~/components/icons/provider-icon";
import { Tooltip } from "~/components/ui/molecules/tooltip";
import { Popover, PopoverContent, PopoverTrigger } from "~/components/ui/molecules/popover";
import { useTimeZone } from "~/hooks/use-time-zone";
import { modelLabel, toolLabel, type ChangeClause } from "~/lib/publish-identity";
import { cn } from "~/utils/cn";
import { formatShortDateTime } from "~/utils/format";

/** One published item in a version list. */
export type VersionListRow = {
  id: string;
  /** "v3"; null when the version is not known yet (it then reads by its publish time). */
  label: string | null;
  publishedAt: number | null;
  publisher: string | null;
  model?: string | null;
  /** Tool ids ("gmail.send_email"); one icon per provider. */
  tools?: readonly string[];
  /** How it differs from the previous publish of the same draft. */
  changes?: readonly ChangeClause[] | null;
  /** "12 runs", "14 chats". */
  usage?: string | null;
  href?: string;
};

/** The draft being edited, shown above its published versions in an editor. */
export type VersionListDraftRow = {
  label: string;
  /** The last published version it has moved on from ("v3"). */
  editedSince: string | null;
  /** Whether this exact version is already published; null when not known. */
  published: boolean | null;
};

export type VersionListProps = {
  /** The draft's name, for the header. */
  draftName: string;
  /** Published from this draft, newest first. */
  rows: readonly VersionListRow[];
  /** The row the list was opened from, marked "This one". */
  currentId?: string | null;
  draft?: VersionListDraftRow | null;
  /** Items from other drafts that carry the same name. */
  alsoCalled?: readonly VersionListRow[];
  /** Actions under the list, e.g. "Show only these". */
  footer?: ReactNode;
};

/** Clause text: "Model changed", "added Gmail send", "prompt edited (+212 -40)". */
export function useChangeText(): (clause: ChangeClause) => string {
  const { t } = useTranslation();
  return (clause) => {
    switch (clause.kind) {
      case "model":
        return t("publishIdentity.change.model", "Model changed");
      case "toolsAdded":
        return t("publishIdentity.change.toolsAdded", "added {{tools}}", { tools: clause.tools.map(toolLabel).join(", ") });
      case "toolsRemoved":
        return t("publishIdentity.change.toolsRemoved", "removed {{tools}}", { tools: clause.tools.map(toolLabel).join(", ") });
      case "prompt":
        return t("publishIdentity.change.prompt", "prompt edited");
      case "description":
        return t("publishIdentity.change.description", "description edited");
      case "tags":
        return t("publishIdentity.change.tags", "tags changed");
      case "settings":
        return t("publishIdentity.change.settings", "settings changed");
      case "trigger":
        return t("publishIdentity.change.trigger", "trigger changed");
      case "nodesAdded":
        return t("publishIdentity.change.nodesAdded", "{{count}} steps added", { count: clause.count });
      case "nodesRemoved":
        return t("publishIdentity.change.nodesRemoved", "{{count}} steps removed", { count: clause.count });
      case "agentsAdded":
        return t("publishIdentity.change.agentsAdded", "added {{agents}}", { agents: clause.agents.join(", ") });
      case "agentsRemoved":
        return t("publishIdentity.change.agentsRemoved", "removed {{agents}}", { agents: clause.agents.join(", ") });
    }
  };
}

/** The tool marks of one version: one icon per provider, named on hover and to assistive tech. */
export function ToolIcons({ tools, max = 6 }: { tools: readonly string[]; max?: number }) {
  const byProvider = new Map<string, string[]>();
  for (const id of tools) {
    const slug = id.split(".")[0]?.trim();
    if (!slug) continue;
    byProvider.set(slug, [...(byProvider.get(slug) ?? []), id]);
  }
  const providers = [...byProvider.entries()];
  if (providers.length === 0) return null;
  const shown = providers.slice(0, max);
  const extra = providers.length - shown.length;
  return (
    <span className="inline-flex items-center gap-[3px] align-middle">
      {shown.map(([slug, ids]) => {
        const label = ids.map(toolLabel).join(", ");
        return (
          <Tooltip key={slug} label={label}>
            <span
              role="img"
              aria-label={label}
              className="inline-flex size-[18px] items-center justify-center rounded-[5px] bg-[var(--bg-primary)] shadow-[0_0_0_0.5px_var(--border-default)]"
            >
              <ProviderIcon slug={slug} size={11} />
            </span>
          </Tooltip>
        );
      })}
      {extra > 0 ? <span className="text-caption tabular-nums text-[var(--text-muted)]">+{extra}</span> : null}
    </span>
  );
}

function RowBody({ row, flag }: { row: VersionListRow; flag?: string | null }) {
  const timeZone = useTimeZone();
  const changeText = useChangeText();
  const when = row.publishedAt != null ? formatShortDateTime(row.publishedAt, timeZone) : null;
  const changes = (row.changes ?? []).slice(0, 2).map(changeText);
  const facts = [changes.length ? changes.join(", ") : null, row.usage].filter(Boolean);
  return (
    <>
      <span className="flex min-w-0 items-baseline gap-1.5 text-small font-medium">
        <span className="whitespace-nowrap tabular-nums text-[var(--text-primary)]">{when ?? row.label}</span>
        {row.publisher ? <span className="truncate text-[var(--text-muted)]">{row.publisher}</span> : null}
        {flag ? <span className="ml-auto shrink-0 whitespace-nowrap text-caption text-[var(--text-muted)]">{flag}</span> : null}
      </span>
      {row.model || row.tools?.length ? (
        <span className="flex min-w-0 items-center gap-1.5 text-small leading-5 text-[var(--text-secondary)]">
          {row.model ? <span className="truncate">{modelLabel(row.model)}</span> : null}
          {row.tools?.length ? <ToolIcons tools={row.tools} /> : null}
        </span>
      ) : null}
      {facts.length ? (
        <span className="block text-small leading-4 text-[var(--text-muted)]">
          {facts.map((fact, i) => (
            <span key={i}>
              {i > 0 ? " · " : null}
              {i === 0 && changes.length ? fact!.charAt(0).toUpperCase() + fact!.slice(1) : fact}
            </span>
          ))}
        </span>
      ) : null}
    </>
  );
}

const ROW_BASE = "grid gap-x-2 gap-y-0.5 rounded-[8px] px-2 py-[7px] outline-none transition-colors duration-fast ease-out";
/** A row with a version badge gets a badge column; one without (label not known yet) reads by its time alone. */
const rowClass = (labelled: boolean) => cn(ROW_BASE, labelled ? "grid-cols-[30px_minmax(0,1fr)]" : "grid-cols-[minmax(0,1fr)]");

function Badge({ label }: { label: string }) {
  return (
    <span className="self-start justify-self-start rounded-[5px] bg-[var(--bg-primary)] px-[5px] text-caption font-medium leading-4 tabular-nums text-[var(--text-secondary)] shadow-[0_0_0_0.5px_var(--border-default)]">
      {label}
    </span>
  );
}

/** Every version published from one draft, all equal; the newest is a fact about the set, not a status. */
export function VersionList({ draftName, rows, currentId, draft, alsoCalled = [], footer }: VersionListProps) {
  const { t } = useTranslation();
  const newestId = rows[0]?.id ?? null;
  const rowFlag = (row: VersionListRow) => {
    const flags = [
      row.id === currentId ? t("publishIdentity.thisOne", "This one") : null,
      row.id === newestId ? t("publishIdentity.newest", "newest") : null,
    ].filter(Boolean);
    return flags.length ? flags.join(" · ") : null;
  };
  const published = (row: VersionListRow) =>
    row.label ? (
      <div className="flex flex-col">
        <Badge label={row.label} />
      </div>
    ) : null;
  return (
    <div className="flex w-[min(360px,calc(100vw-32px))] flex-col text-[var(--text-primary)]">
      <div className="border-b border-solid border-[var(--color-border-subtle)] px-3 pb-2.5 pt-3">
        <p className="flex items-center gap-1.5 text-body font-medium">
          <GitBranch className="size-3.5 shrink-0 text-[var(--text-muted)]" strokeWidth={2} aria-hidden />
          <span className="min-w-0 truncate">
            {draft
              ? t("publishIdentity.versionsOfDraft", "Versions of this draft")
              : t("publishIdentity.fromDraft", "From draft {{name}}", { name: draftName })}
          </span>
        </p>
        <p className="mt-0.5 text-small text-[var(--text-muted)]">
          {t("publishIdentity.listSubtitle", "{{count}} published from this draft. Each one is separate and keeps working.", {
            count: rows.length,
          })}
        </p>
      </div>
      <div className="flex max-h-[min(420px,60vh)] flex-col gap-px overflow-y-auto p-1">
        {draft ? (
          <div className={cn(rowClass(true), "bg-[var(--bg-secondary)]")}>
            <Badge label={draft.label} />
            <span className="flex min-w-0 flex-col">
              <span className="flex items-baseline gap-1.5 text-small font-medium">
                <span>{t("publishIdentity.editing", "Editing")}</span>
                {draft.published != null ? (
                  <span className="ml-auto text-caption text-[var(--text-muted)]">
                    {draft.published
                      ? t("publishIdentity.publishedFlag", "Published")
                      : t("publishIdentity.notPublished", "Not published")}
                  </span>
                ) : null}
              </span>
              {draft.editedSince ? (
                <span className="text-small text-[var(--text-secondary)]">
                  {t("publishIdentity.editedSince", "Edited since {{label}} was published", { label: draft.editedSince })}
                </span>
              ) : null}
            </span>
          </div>
        ) : null}
        {rows.map((row) => {
          const body = (
            <>
              {published(row)}
              <span className="flex min-w-0 flex-col">
                <RowBody row={row} flag={rowFlag(row)} />
              </span>
            </>
          );
          return row.href && row.id !== currentId ? (
            <Link
              key={row.id}
              to={row.href}
              className={cn(rowClass(row.label != null), "hover:bg-[var(--bg-secondary)] focus-visible:shadow-[var(--shadow-focus)]")}
            >
              {body}
            </Link>
          ) : (
            <div key={row.id} className={cn(rowClass(row.label != null), row.id === currentId && "bg-[var(--bg-secondary)]")}>
              {body}
            </div>
          );
        })}
      </div>
      {alsoCalled.length ? (
        <>
          <p className="border-t border-solid border-[var(--color-border-subtle)] px-3 pb-1 pt-2 text-caption font-medium text-[var(--text-muted)]">
            {t("publishIdentity.alsoCalled", "Also called {{name}}", { name: draftName })}
          </p>
          <div className="flex flex-col gap-px px-1 pb-1">
            {alsoCalled.map((row) => {
              const body = (
                <span className="flex min-w-0 flex-col">
                  <RowBody row={{ ...row, changes: null }} flag={t("publishIdentity.differentDraft", "a different draft")} />
                </span>
              );
              return row.href ? (
                <Link
                  key={row.id}
                  to={row.href}
                  className="rounded-[8px] px-2 py-[7px] outline-none hover:bg-[var(--bg-secondary)] focus-visible:shadow-[var(--shadow-focus)]"
                >
                  {body}
                </Link>
              ) : (
                <div key={row.id} className="px-2 py-[7px]">
                  {body}
                </div>
              );
            })}
          </div>
        </>
      ) : null}
      {footer ? (
        <div className="flex gap-2 border-t border-solid border-[var(--color-border-subtle)] px-3 pb-2.5 pt-2">{footer}</div>
      ) : null}
    </div>
  );
}

/**
 * The version badge after a published item's name ("v3"). Sized as text so
 * it never grows the card banner or the list row; it re-enables pointer events
 * because cards make their banner click-through to the card link.
 */
export const VersionBadge = forwardRef<HTMLButtonElement, { label: string } & ComponentPropsWithoutRef<"button">>(
  function VersionBadge({ label, className, ...props }, ref) {
    const { t } = useTranslation();
    return (
      <button
        ref={ref}
        type="button"
        aria-label={t("publishIdentity.badgeLabel", "Version {{label}}, show all versions", { label })}
        className={cn(
          "pointer-events-auto relative z-20 inline-flex shrink-0 cursor-pointer items-center rounded-[5px] px-[5px] py-px",
          "text-caption font-medium leading-[14px] tabular-nums text-[var(--text-secondary)]",
          "bg-[color:color-mix(in_srgb,var(--bg-primary)_70%,transparent)] shadow-[0_0_0_0.5px_var(--border-default)]",
          "transition-colors duration-fast ease-out hover:text-[var(--text-primary)] focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)]",
          "data-[state=open]:text-[var(--text-primary)] data-[state=open]:shadow-[0_0_0_0.5px_var(--border-default),0_0_0_2.5px_color-mix(in_srgb,var(--accent-blue)_22%,transparent)]",
          className,
        )}
        {...props}
      >
        {label}
      </button>
    );
  },
);

/** A trigger (the badge, or an editor's version chip) that opens the version list. */
export function VersionPopover({ trigger, ...list }: VersionListProps & { trigger: ReactElement }) {
  return (
    <Popover>
      <PopoverTrigger asChild>{trigger}</PopoverTrigger>
      <PopoverContent
        align="start"
        className="overflow-hidden p-0"
        // The badge sits inside a card link; keep clicks in the list from reaching it.
        onClick={(event) => event.stopPropagation()}
      >
        <VersionList {...list} />
      </PopoverContent>
    </Popover>
  );
}
