import { useEffect, useId, useState } from "react";
import { ArrowUpRight, Clock, GitBranch, Link2 } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";

import { useChangeText } from "~/components/library/version-list";
import { Callout } from "~/components/ui/molecules/callout";
import { useTimeZone } from "~/hooks/use-time-zone";
import type { PublishClash } from "~/lib/publish-clash";
import { modelLabel, toolLabel, type ChangeClause } from "~/lib/publish-identity";
import { cn } from "~/utils/cn";
import { formatShortDate, formatShortDateTime } from "~/utils/format";

export type PublishKind = "agent" | "workflow";

/** Another published item, as the dialog shows it. */
export type PublishedPeer = {
  name: string;
  /** "you", "Mei Lin", "Echo". */
  publisher: string | null;
  publishedAt: number | null;
  /** "Webhook · 2 nodes · 12 runs". */
  facts: string | null;
  href: string | null;
};

/**
 * Everything the publish dialog needs to say what this publish sits beside.
 * Callers pass it only with the `publish-clash` flag on; without it the
 * dialog is the plain one.
 */
export type PublishIdentity = {
  /** The name the draft will publish under unless renamed here. */
  name: string;
  /** Label of the version being published ("v4"); null when unknown. */
  versionLabel: string | null;
  clash: PublishClash | null;
  /** The newest earlier publish of this draft (republish case). */
  previous: { label: string | null; publishedAt: number | null; usage: string | null } | null;
  /** Labels of every earlier publish of this draft, newest first. */
  siblingLabels: readonly string[];
  /** How this differs from `previous`; null while unknown. */
  changes: readonly ChangeClause[] | null;
  /** The unrelated item with this name (name case, or alongside a republish). */
  sameName: PublishedPeer | null;
  suggestions: readonly string[];
  /** A schedule the previous publish keeps running (workflows). */
  schedule: { label: string; href: string | null } | null;
  /** False where the name cannot be changed from the dialog (an older version). */
  canRename: boolean;
};

type Mode = "version" | "variant";

/** The dialog's local choice: publish as a new version, or under a new name. */
export function usePublishIdentityState(identity: PublishIdentity | null | undefined, open: boolean) {
  const { t } = useTranslation();
  const [mode, setMode] = useState<Mode>("version");
  const [name, setName] = useState(identity?.name ?? "");
  // A fresh choice every time the dialog opens.
  useEffect(() => {
    if (open) {
      setMode("version");
      setName(identity?.name ?? "");
    }
  }, [open, identity?.name]);

  const kind = identity?.clash?.kind ?? null;
  const editing = identity?.canRename === true && (kind === "name" || (kind === "republish" && mode === "variant"));
  const trimmed = name.trim();
  const renamed = editing && trimmed && trimmed !== identity?.name.trim() ? trimmed : null;
  const label = identity?.versionLabel;

  let buttonLabel: string | null = null;
  if (identity && kind) {
    if (renamed) buttonLabel = t("publishIdentity.renameAndPublish", "Rename and publish");
    else if (kind === "name") buttonLabel = t("publishIdentity.publishSameName", "Publish with the same name");
    else buttonLabel = label ? t("publishIdentity.publishLabel", "Publish {{label}}", { label }) : null;
  }
  return { mode, setMode, name, setName, editing, renamed, buttonLabel, blankName: editing && !trimmed };
}

function ChangeSummary({ identity }: { identity: PublishIdentity }) {
  const { t } = useTranslation();
  const timeZone = useTimeZone();
  const changeText = useChangeText();
  const since = identity.previous?.label ?? null;
  const at = identity.previous?.publishedAt != null ? formatShortDateTime(identity.previous.publishedAt, timeZone) : null;
  const changes = identity.changes;
  const heading = since
    ? t("publishIdentity.changesSince", "Changes since {{label}}", { label: since })
    : t("publishIdentity.changesSinceLast", "Changes since the last publish");
  return (
    <div>
      <p className="mb-1.5 flex flex-wrap items-baseline gap-x-1.5 text-small font-medium text-[var(--text-secondary)]">
        {heading}
        {at ? <span className="font-normal text-[var(--text-muted)]">{t("publishIdentity.publishedAt", "published {{when}}", { when: at })}</span> : null}
      </p>
      <div className="rounded-[10px] bg-[var(--bg-secondary)] px-3 py-2.5 text-small shadow-[0_0_0_0.5px_var(--border-default)]">
        {changes == null ? (
          <p className="text-[var(--text-muted)]">{t("publishIdentity.changesLoading", "Comparing with the last publish…")}</p>
        ) : changes.length === 0 ? (
          <p className="text-[var(--text-secondary)]">
            {since
              ? t("publishIdentity.nothingChanged", "Nothing changed since {{label}}. This publishes an identical copy.", { label: since })
              : t("publishIdentity.nothingChangedLast", "Nothing changed since the last publish. This publishes an identical copy.")}
          </p>
        ) : (
          <ul className="flex flex-col gap-1">
            {changes.map((clause, i) => (
              <li key={i} className="flex flex-wrap items-center gap-x-1.5 text-[var(--text-primary)]">
                <ChangeLine clause={clause} fallback={changeText(clause)} />
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

/** The dialog spells out a few clauses in full ("Gemini Flash -> Gemini Pro"); the rest read as on the list. */
function ChangeLine({ clause, fallback }: { clause: ChangeClause; fallback: string }) {
  const { t } = useTranslation();
  const sentence = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
  switch (clause.kind) {
    case "model":
      return (
        <>
          <span className="text-[var(--text-muted)]">{t("publishIdentity.modelLabel", "Model")}</span>
          <span className="text-[var(--text-muted)]">{modelLabel(clause.from)}</span>
          <span aria-hidden className="text-[var(--text-muted)]">→</span>
          <span className="sr-only">{t("publishIdentity.to", "to")}</span>
          <span>{modelLabel(clause.to)}</span>
        </>
      );
    case "prompt":
      return (
        <>
          <span>{t("publishIdentity.promptEdited", "Prompt edited")}</span>
          <span className="tabular-nums text-[var(--accent-dark-green)]">+{clause.added}</span>
          <span className="tabular-nums text-[var(--text-muted)]">-{clause.removed}</span>
          <span className="text-[var(--text-muted)]">{t("publishIdentity.characters", "characters")}</span>
        </>
      );
    case "toolsAdded":
      return <span>{t("publishIdentity.toolsAddedLine", "Added {{tools}}", { tools: clause.tools.map(toolLabel).join(", ") })}</span>;
    default:
      return <span>{sentence(fallback)}</span>;
  }
}

function NameField({
  identity,
  name,
  onChange,
  kind,
}: {
  identity: PublishIdentity;
  name: string;
  onChange: (value: string) => void;
  kind: PublishKind;
}) {
  const { t } = useTranslation();
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-small font-medium text-[var(--text-secondary)]">
        {t("publishIdentity.name", "Name")}
      </label>
      <input
        id={id}
        value={name}
        onChange={(event) => onChange(event.target.value)}
        onFocus={(event) => event.currentTarget.select()}
        autoFocus
        maxLength={120}
        className="h-[34px] w-full rounded-[8px] border border-solid border-[var(--color-border-default)] bg-[var(--bg-primary)] px-2.5 text-body text-[var(--text-primary)] outline-none focus-visible:shadow-[var(--shadow-focus)]"
      />
      {identity.suggestions.length ? (
        <div className="mt-2 flex flex-wrap items-center gap-1.5 text-small text-[var(--text-muted)]">
          {t("publishIdentity.try", "Try")}
          {identity.suggestions.map((suggestion) => (
            <button
              key={suggestion}
              type="button"
              onClick={() => onChange(suggestion)}
              className="inline-flex h-6 items-center rounded-[7px] bg-[var(--bg-secondary)] px-2 text-small font-medium text-[var(--text-primary)] shadow-elevation-0 transition-colors duration-fast ease-out hover:bg-[var(--bg-tertiary)] focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)]"
            >
              {suggestion}
            </button>
          ))}
        </div>
      ) : null}
      <p className="mt-1.5 text-small text-[var(--text-muted)]">
        {kind === "agent"
          ? t("publishIdentity.renameNoteAgent", "The draft is renamed too, so later publishes keep this name.")
          : t("publishIdentity.renameNoteWorkflow", "The draft is renamed too, so later publishes keep this name.")}
      </p>
    </div>
  );
}

function PeerRow({ peer }: { peer: PublishedPeer }) {
  const { t } = useTranslation();
  const timeZone = useTimeZone();
  const meta = [peer.publisher, peer.publishedAt != null ? formatShortDate(peer.publishedAt, timeZone) : null, peer.facts]
    .filter(Boolean)
    .join(" · ");
  return (
    <div className="mt-2 flex items-center gap-2 rounded-[8px] bg-[var(--bg-primary)] px-2 py-[7px] shadow-[0_0_0_0.5px_var(--border-default)]">
      <span className="min-w-0 flex-1">
        <span className="block truncate text-small font-medium text-[var(--text-primary)]">{peer.name}</span>
        {meta ? <span className="block truncate text-caption text-[var(--text-muted)]">{meta}</span> : null}
      </span>
      {peer.href ? (
        <Link
          to={peer.href}
          target="_blank"
          rel="noreferrer"
          className="inline-flex shrink-0 items-center gap-0.5 rounded-[4px] text-small font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)]"
        >
          {t("publishIdentity.open", "Open")}
          <ArrowUpRight className="size-3" strokeWidth={2} aria-hidden />
        </Link>
      ) : null}
    </div>
  );
}

/** The dialog body for a publish that sits beside an earlier one, or beside a same-name item. */
export function PublishIdentityBody({
  identity,
  kind,
  state,
}: {
  identity: PublishIdentity;
  kind: PublishKind;
  state: ReturnType<typeof usePublishIdentityState>;
}) {
  const { t, i18n } = useTranslation();
  const clash = identity.clash;
  const radioName = useId();
  if (!clash) return null;

  if (clash.kind === "name") {
    const peer = identity.sameName;
    return (
      <div className="flex flex-col gap-3.5">
        <Callout
          tone="neutral"
          announce="off"
          icon={<Link2 />}
          title={
            kind === "agent"
              ? t("publishIdentity.sameNameAgent", "Another agent is called {{name}}", { name: clash.other.name })
              : t("publishIdentity.sameNameWorkflow", "Another workflow is called {{name}}", { name: clash.other.name })
          }
        >
          {t("publishIdentity.sameNameBody", "It came from a different draft, so the two are unrelated and will sit side by side.")}
          {peer ? <PeerRow peer={peer} /> : null}
        </Callout>
        {identity.canRename ? <NameField identity={identity} name={state.name} onChange={state.setName} kind={kind} /> : null}
      </div>
    );
  }

  const others = [...new Set(identity.siblingLabels.filter(Boolean))];
  const beside =
    others.length > 0
      ? new Intl.ListFormat(i18n.resolvedLanguage ?? "en", { style: "long", type: "conjunction" }).format([...others].reverse())
      : null;
  // Publishing a version that is already out (nothing saved since) adds an identical copy.
  const alreadyOut = identity.versionLabel != null && others.includes(identity.versionLabel);
  return (
    <div className="flex flex-col gap-3.5">
      <ChangeSummary identity={identity} />
      <fieldset>
        <legend className="mb-1.5 text-small font-medium text-[var(--text-secondary)]">{t("publishIdentity.publishAs", "Publish as")}</legend>
        <div className="overflow-hidden rounded-[10px] shadow-[0_0_0_0.5px_var(--border-default)]">
          {(
            [
              {
                value: "version" as const,
                title: t("publishIdentity.newVersionOf", "New version of {{name}}", { name: identity.name }),
                body: alreadyOut
                  ? t("publishIdentity.newVersionBodyCopy", "Same name. {{label}} is already published, so this adds an identical copy beside it.", {
                      label: identity.versionLabel,
                    })
                  : identity.versionLabel && beside
                    ? t("publishIdentity.newVersionBody", "Same name. It appears as {{label}} beside {{others}}.", {
                        label: identity.versionLabel,
                        others: beside,
                      })
                    : t("publishIdentity.newVersionBodyPlain", "Same name. It appears beside the earlier ones; none of them change."),
              },
              {
                value: "variant" as const,
                title: t("publishIdentity.separateVariant", "Separate variant"),
                body:
                  kind === "agent"
                    ? t("publishIdentity.separateVariantAgent", "Give it its own name so it reads as a different agent.")
                    : t("publishIdentity.separateVariantWorkflow", "Give it its own name so it reads as a different workflow."),
              },
            ] as const
          )
            .filter((option) => option.value === "version" || identity.canRename)
            .map((option, i) => (
              <label
                key={option.value}
                className={cn(
                  "grid cursor-pointer grid-cols-[16px_minmax(0,1fr)] gap-2.5 px-3 py-2.5",
                  i > 0 && "border-t border-solid border-[var(--color-border-subtle)]",
                  state.mode === option.value && "bg-[var(--bg-secondary)]",
                )}
              >
                <input
                  type="radio"
                  name={radioName}
                  value={option.value}
                  checked={state.mode === option.value}
                  onChange={() => state.setMode(option.value)}
                  className="mt-[3px] size-3.5 accent-[var(--text-primary)]"
                />
                <span>
                  <span className="block text-body font-medium text-[var(--text-primary)]">{option.title}</span>
                  <span className="block text-small text-[var(--text-muted)]">{option.body}</span>
                </span>
              </label>
            ))}
        </div>
      </fieldset>
      {state.mode === "variant" && identity.canRename ? (
        <NameField identity={identity} name={state.name} onChange={state.setName} kind={kind} />
      ) : null}
      {identity.previous?.usage ? (
        <p className="flex gap-2 text-small text-[var(--text-secondary)]">
          <GitBranch className="mt-0.5 size-3.5 shrink-0 text-[var(--text-muted)]" strokeWidth={2} aria-hidden />
          <span>
            {t("publishIdentity.usageStays", "{{label}} has {{usage}}. They stay on {{label}}.", {
              label: identity.previous.label ?? t("publishIdentity.theLastOne", "The last one"),
              usage: identity.previous.usage,
            })}
          </span>
        </p>
      ) : null}
      {identity.schedule ? (
        <p className="flex gap-2 text-small text-[var(--text-secondary)]">
          <Clock className="mt-0.5 size-3.5 shrink-0 text-[var(--text-muted)]" strokeWidth={2} aria-hidden />
          <span>
            {t("publishIdentity.scheduleBoth", "The last one also runs {{schedule}}. After this publish both will run then.", {
              schedule: identity.schedule.label,
            })}{" "}
            {identity.schedule.href ? (
              <Link
                to={identity.schedule.href}
                target="_blank"
                rel="noreferrer"
                className="font-medium text-[var(--text-primary)] underline-offset-2 hover:underline"
              >
                {t("publishIdentity.openIt", "Open it")}
              </Link>
            ) : null}
          </span>
        </p>
      ) : null}
      {identity.sameName ? (
        <p className="text-small text-[var(--text-secondary)]">
          {t("publishIdentity.alsoCalledLine", "{{owner}} also published something called {{name}}.", {
            owner: identity.sameName.publisher ?? t("publishIdentity.someone", "Someone"),
            name: identity.sameName.name,
          })}
        </p>
      ) : null}
    </div>
  );
}
