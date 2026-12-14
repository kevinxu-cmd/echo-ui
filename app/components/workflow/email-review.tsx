import { useEffect, useId, useMemo, useRef, useState, type FocusEvent, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { CircleAlert, FileText, FileWarning, Info, Loader2, TriangleAlert, X } from "lucide-react";

import { Checkbox } from "~/components/ui/atoms/checkbox";
import { Tooltip } from "~/components/ui/molecules/tooltip";
import { findRunFile, runFilePreviewEntry, type RunFileRef } from "~/components/workflow/run/run-file-lookup";
import { FilePreviewOverlay, runFileUrl, type FileEntry } from "~/components/workflow/run/run-file-preview-panel";
import {
  NOTHING_TYPED,
  parseRecipient,
  splitRecipient,
  type EmailReview,
  type TypedRecipients,
} from "~/lib/review-payload";
import type { RunStepDetail } from "~/lib/workflows.mappers";
import { cn } from "~/utils/cn";

type ResolveFile = (fileId: string) => RunFileRef | null;

const FOCUS_RING = "focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)]";
// Text fields show the caret, not a ring: a browser treats every click into one as keyboard focus.
const NO_RING = "focus:outline-none";
// Chips truncate, so their tooltips carry the full text; long unbroken addresses still wrap.
const TIP_CLASS = "max-w-[360px] [overflow-wrap:anywhere]";

/**
 * Chip tooltips open on hover and on Tab, not when a script hands focus back from a closed layer (the
 * preview), where they would sit over the email. That focus arrives from nowhere: the layer is gone, so
 * there is no relatedTarget. :focus-visible cannot tell them apart, since the Escape that closed it counts.
 */
function tooltipOnTabOnly(event: FocusEvent<HTMLElement>) {
  // Radix leaves the tooltip shut when the focus event is default-prevented.
  if (event.relatedTarget == null) event.preventDefault();
}

function None() {
  const { t } = useTranslation("common");
  return <span className="text-small text-[var(--text-muted)]">{t("workflow.approval.email.none", "None")}</span>;
}

function Sheet({ children }: { children: ReactNode }) {
  return (
    <div className="divide-y divide-border-subtle overflow-hidden rounded-[8px] border border-solid border-border-subtle bg-[var(--bg-primary)]">
      {children}
    </div>
  );
}

function Row({ label, htmlFor, children }: { label: string; htmlFor?: string; children: ReactNode }) {
  const Label = htmlFor ? "label" : "span";
  return (
    <div className="flex items-baseline gap-2 px-3 py-1.5">
      <Label htmlFor={htmlFor} className="w-[52px] shrink-0 text-small text-[var(--text-muted)]">
        {label}
      </Label>
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}

function RecipientChip({
  recipient,
  showAddress,
  onRemove,
}: {
  recipient: string;
  showAddress: boolean;
  onRemove?: () => void;
}) {
  const { t } = useTranslation("common");
  const { name, address } = splitRecipient(recipient);
  // Approve stays off until such an entry is replaced; a blank one still needs a name to be removed by.
  const invalid = parseRecipient(recipient) == null;
  const label = name ?? (address || t("workflow.approval.email.blankRecipient", "Blank"));
  return (
    <Tooltip label={name ? `${name} <${address}>` : label} className={TIP_CLASS}>
      <span
        // Read-only chips take focus so the full text is reachable by keyboard; editable ones open it from their remove button.
        tabIndex={onRemove ? undefined : 0}
        onFocus={tooltipOnTabOnly}
        className={cn(
          "inline-flex h-[22px] max-w-full items-center gap-1 rounded-full pl-2 text-small",
          invalid
            ? "bg-[var(--accent-red-tint)] text-[var(--accent-dark-red)]"
            : "bg-[var(--bg-tertiary)] text-[var(--text-primary)]",
          onRemove ? "pr-0.5" : cn("pr-2", FOCUS_RING),
        )}
      >
        {invalid ? <CircleAlert className="-ml-0.5 size-3 shrink-0" strokeWidth={2.4} aria-hidden /> : null}
        <span className="truncate">{label}</span>
        {name ? (
          // The name is what the operator checks: from a zero basis the address only takes what the name leaves
          // (a shrink weight still shaves a sub-pixel off the name, enough for an ellipsis).
          <span className={showAddress ? "min-w-0 flex-1 truncate text-[var(--text-muted)]" : "sr-only"}>
            {address}
          </span>
        ) : null}
        {invalid ? (
          <span className="sr-only">{t("workflow.approval.email.notARecipient", "Not an email address")}</span>
        ) : null}
        {onRemove ? (
          <button
            type="button"
            data-remove
            onClick={onRemove}
            aria-label={t("workflow.approval.email.removeRecipient", "Remove {{name}}", { name: label })}
            className={cn(
              // An ink wash, not --bg-hover: that token is lighter than this chip's --bg-tertiary fill in light mode.
              "flex size-[18px] shrink-0 items-center justify-center rounded-full text-[var(--text-muted)] transition-colors duration-fast ease-out hover:bg-[color-mix(in_srgb,var(--text-primary)_10%,transparent)] hover:text-[var(--text-primary)]",
              FOCUS_RING,
            )}
          >
            <X className="size-3" strokeWidth={2.4} aria-hidden />
          </button>
        ) : null}
      </span>
    </Tooltip>
  );
}

function Recipients({
  field,
  recipients,
  onChange,
  defaultText = "",
  onTextChange,
}: {
  field: "to" | "cc";
  recipients: string[];
  onChange?: (next: string[]) => void;
  defaultText?: string;
  onTextChange?: (text: string) => void;
}) {
  const { t } = useTranslation("common");
  const errorId = useId();
  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [draft, setDraft] = useState(defaultText);
  // Text put back from an earlier visit is marked at once: it was already left unfinished once.
  const [invalid, setInvalid] = useState(() => defaultText.trim() !== "" && !parseRecipient(defaultText));
  const [composing, setComposing] = useState(false);
  // The main contact is what the operator checks first, so To shows its address inline.
  const showAddress = field === "to";

  function setText(text: string) {
    setDraft(text);
    onTextChange?.(text);
  }

  function commit() {
    if (!onChange || !draft.trim()) return;
    const recipient = parseRecipient(draft);
    if (!recipient) {
      setInvalid(true);
      return;
    }
    onChange([...recipients, recipient]);
    setText("");
  }

  function remove(index: number) {
    // The clicked button unmounts, so hand focus to the next chip's remove button, or the add input.
    const buttons = listRef.current?.querySelectorAll<HTMLButtonElement>("[data-remove]");
    (buttons?.[index + 1] ?? inputRef.current)?.focus();
    onChange?.(recipients.filter((_, j) => j !== index));
  }

  // Keys follow the recipient, not its position, so the chips after a removed one keep their DOM (and focus).
  const seen = new Map<string, number>();
  const keys = recipients.map((recipient) => {
    const n = seen.get(recipient) ?? 0;
    seen.set(recipient, n + 1);
    return `${recipient}#${n}`;
  });

  if (!onChange && recipients.length === 0) return <None />;
  return (
    <>
      <div ref={listRef} className="flex flex-wrap items-center gap-x-1.5 gap-y-1">
        {recipients.map((recipient, i) => (
          <RecipientChip
            key={keys[i]}
            recipient={recipient}
            showAddress={showAddress}
            onRemove={onChange ? () => remove(i) : undefined}
          />
        ))}
        {onChange ? (
          <input
            ref={inputRef}
            value={draft}
            onChange={(e) => {
              setText(e.target.value);
              setInvalid(false);
            }}
            onCompositionStart={() => setComposing(true)}
            onCompositionEnd={() => setComposing(false)}
            onKeyDown={(e) => {
              // An Enter that confirms an IME candidate must not commit the half-typed name: `isComposing`
              // per event, plus the flag for keydowns that never carry it (the chat composer's double guard).
              if (e.key !== "Enter" || composing || e.nativeEvent.isComposing) return;
              e.preventDefault();
              commit();
            }}
            onBlur={commit}
            aria-label={
              field === "to"
                ? t("workflow.approval.email.addTo", "Add a To recipient")
                : t("workflow.approval.email.addCc", "Add a Cc recipient")
            }
            aria-invalid={invalid || undefined}
            aria-describedby={invalid ? errorId : undefined}
            placeholder={t("workflow.approval.email.add", "Add")}
            className={cn(
              // -ml-1 pulls the padded box into the gap, so the text sits on the chip column even when it wraps.
              "-ml-1 h-[22px] min-w-[8rem] flex-1 rounded-[6px] bg-transparent px-1 text-small text-[var(--text-primary)] placeholder:text-[var(--text-muted)]",
              invalid && "bg-[var(--accent-red-tint)]",
              NO_RING,
            )}
          />
        ) : null}
      </div>
      {invalid ? (
        <p id={errorId} className="mt-1 text-small text-[var(--accent-dark-red)]">
          {t("workflow.approval.email.invalidRecipient", "Enter a valid email address.")}
        </p>
      ) : null}
    </>
  );
}

/**
 * Names for attachments no step output names, asked of the file itself: its download says what it is
 * called. Undefined while asking, null when the file cannot be read.
 */
function useFilesByDownload(fileIds: readonly string[], resolveFile: ResolveFile) {
  const [found, setFound] = useState<Record<string, RunFileRef | null>>({});
  const unnamed = fileIds.filter((fileId) => !resolveFile(fileId)).join(" ");
  useEffect(() => {
    if (!unnamed) return;
    const controller = new AbortController();
    for (const fileId of unnamed.split(" ")) {
      fetch(runFileUrl(fileId), { signal: controller.signal })
        .then((response): RunFileRef | null => {
          // Only the headers are wanted; the preview streams the bytes when it opens.
          void response.body?.cancel();
          if (!response.ok) return null;
          const name = /filename\*=UTF-8''([^;]+)/i.exec(response.headers.get("content-disposition") ?? "")?.[1];
          return { fileId, filename: name ? decodeURIComponent(name) : fileId };
        })
        .catch(() => null)
        .then((file) => {
          if (!controller.signal.aborted) setFound((prev) => ({ ...prev, [fileId]: file }));
        });
    }
    return () => controller.abort();
  }, [unnamed]);
  return (fileId: string): RunFileRef | null | undefined => resolveFile(fileId) ?? found[fileId];
}

function Attachments({
  fileIds,
  resolveFile,
  onPreview,
}: {
  fileIds: string[];
  resolveFile: ResolveFile;
  onPreview: (file: RunFileRef) => void;
}) {
  const { t } = useTranslation("common");
  const fileFor = useFilesByDownload(fileIds, resolveFile);
  if (fileIds.length === 0) return null;
  const chip = "inline-flex h-7 max-w-full items-center gap-1.5 rounded-[8px] border border-solid px-3 text-small font-medium";
  return (
    <div className="flex flex-wrap gap-1.5">
      {fileIds.map((fileId, i) => {
        const file = fileFor(fileId);
        if (file === undefined) {
          return (
            <span key={`${i}:${fileId}`} className={cn(chip, "border-border-subtle text-[var(--text-muted)]")}>
              <Loader2 className="size-3.5 shrink-0 motion-safe:animate-spin" strokeWidth={2} aria-hidden />
              {t("workflow.approval.email.attachmentLoading", "Loading attachment")}
            </span>
          );
        }
        if (!file) {
          return (
            <span
              key={`${i}:${fileId}`}
              className={cn(chip, "border-[var(--accent-red)]/30 bg-[var(--accent-red-tint)] text-[var(--accent-dark-red)]")}
            >
              <FileWarning className="size-3.5 shrink-0" strokeWidth={2} aria-hidden />
              {t("workflow.approval.email.attachmentMissing", "Attachment not found in this run")}
            </span>
          );
        }
        return (
          <Tooltip
            key={`${i}:${fileId}`}
            label={t("workflow.approval.email.previewFile", "Preview {{name}}", { name: file.filename })}
            className={TIP_CLASS}
          >
            <button
              type="button"
              onClick={() => onPreview(file)}
              onFocus={tooltipOnTabOnly}
              className={cn(
                chip,
                "border-border-subtle bg-[var(--bg-primary)] text-[var(--text-primary)] transition-colors duration-fast ease-out hover:bg-[var(--bg-tertiary)]",
                FOCUS_RING,
              )}
            >
              {/\.pdf$/i.test(file.filename) ? (
                // The file name already says PDF, so the badge is for the eye only. White, not --text-inverse: that flips to black in dark mode.
                <span
                  aria-hidden
                  className="shrink-0 rounded-[3px] bg-[var(--accent-bright-red)] px-1 text-caption font-bold leading-[14px] text-white"
                >
                  PDF
                </span>
              ) : (
                <FileText className="size-3.5 shrink-0 text-[var(--text-muted)]" strokeWidth={2} aria-hidden />
              )}
              <span className="truncate">{file.filename}</span>
            </button>
          </Tooltip>
        );
      })}
    </div>
  );
}

/** The drafting step's status and notes, kept out of the email itself; renders nothing when there is nothing to flag. */
export function EmailReviewWarning({
  payload,
  overridden = false,
  onOverriddenChange,
}: {
  payload: EmailReview;
  overridden?: boolean;
  /** Without it the banner is read-only: no override checkbox. */
  onOverriddenChange?: (next: boolean) => void;
}) {
  const { t } = useTranslation("common");
  const notesId = useId();
  const [expanded, setExpanded] = useState(false);
  const blocked = payload.status === "blocked";
  if (!blocked && payload.notes.length === 0) return null;

  const shown = expanded ? payload.notes : payload.notes.slice(0, 1);
  const moreCount = payload.notes.length - 1;
  const Icon = blocked ? TriangleAlert : Info;
  const overrideLabel = t("workflow.approval.email.override", "I've checked this. Send anyway.");
  return (
    <div
      className={cn(
        "rounded-[8px] border border-solid px-3 py-2",
        blocked
          ? "border-[var(--accent-red)]/30 bg-[var(--accent-red-tint)]"
          : "border-[var(--accent-yellow)]/40 bg-[var(--bg-primary)]",
      )}
    >
      <div className="flex gap-2">
        <Icon
          className={cn(
            "mt-px size-4 shrink-0",
            blocked ? "text-[var(--accent-red)]" : "text-[var(--accent-dark-yellow)]",
          )}
          strokeWidth={2}
          aria-hidden
        />
        <div className="min-w-0 flex-1">
          {/* Ink stays on the text tokens: --accent-red on its tint is under 4.5:1 at this size. */}
          <p className="text-balance text-small font-semibold text-[var(--text-primary)]">
            {blocked
              ? t("workflow.approval.email.blockedTitle", "The drafting step says not to send this email")
              : t("workflow.approval.email.notesTitle", "Notes from the drafting step")}
          </p>
          {shown.length > 0 ? (
            <ul id={notesId} className="mt-1 flex flex-col gap-1.5">
              {shown.map((note, i) => (
                <li key={i} className="whitespace-pre-wrap break-words text-small text-[var(--text-secondary)]">
                  {note}
                </li>
              ))}
            </ul>
          ) : null}
          {moreCount > 0 ? (
            <button
              type="button"
              aria-expanded={expanded}
              aria-controls={notesId}
              onClick={() => setExpanded((open) => !open)}
              className={cn(
                "mt-1 rounded-[4px] text-small font-medium text-[var(--text-secondary)] underline decoration-dotted underline-offset-2 hover:text-[var(--text-primary)]",
                FOCUS_RING,
              )}
            >
              {expanded
                ? t("workflow.approval.email.fewerNotes", "Show fewer notes")
                : t("workflow.approval.email.moreNotes", "{{count}} more notes", { count: moreCount })}
            </button>
          ) : null}
        </div>
      </div>
      {blocked && onOverriddenChange ? (
        <label className="mt-2 flex cursor-pointer items-center gap-2 border-t border-solid border-[var(--accent-red)]/30 pt-2 text-small font-medium text-[var(--text-primary)]">
          <Checkbox
            checked={overridden}
            onChange={() => onOverriddenChange(!overridden)}
            ariaLabel={overrideLabel}
            className={overridden ? "border-[var(--accent-red)] bg-[var(--accent-red)]" : undefined}
          />
          {overrideLabel}
        </label>
      ) : null}
    </div>
  );
}

/** The email as it will be sent, read-only. */
export function EmailReviewSheet({
  payload,
  resolveFile,
  onPreview,
}: {
  payload: EmailReview;
  resolveFile: ResolveFile;
  onPreview: (file: RunFileRef) => void;
}) {
  const { t } = useTranslation("common");
  const hasContent = payload.body !== "" || payload.attachments.length > 0;
  return (
    <Sheet>
      <Row label={t("workflow.approval.email.to", "To")}>
        <Recipients field="to" recipients={payload.to} />
      </Row>
      {payload.cc.length > 0 ? (
        <Row label={t("workflow.approval.email.cc", "Cc")}>
          <Recipients field="cc" recipients={payload.cc} />
        </Row>
      ) : null}
      <Row label={t("workflow.approval.email.subject", "Subject")}>
        {payload.subject ? (
          <p className="break-words text-body font-semibold text-[var(--text-primary)]">{payload.subject}</p>
        ) : (
          <None />
        )}
      </Row>
      {hasContent ? (
        <div className="flex flex-col gap-3 p-3">
          {payload.body ? (
            <p className="whitespace-pre-wrap break-words text-body text-[var(--text-primary)]">{payload.body}</p>
          ) : null}
          <Attachments fileIds={payload.attachments} resolveFile={resolveFile} onPreview={onPreview} />
        </div>
      ) : null}
    </Sheet>
  );
}

/** Compose-style editor for the same email; attachments stay fixed. */
export function EmailReviewEditor({
  value,
  onChange,
  resolveFile,
  onPreview,
  defaultTyped = NOTHING_TYPED,
  onTypedChange,
}: {
  value: EmailReview;
  onChange: (next: EmailReview) => void;
  resolveFile: ResolveFile;
  onPreview: (file: RunFileRef) => void;
  /** Text to put back in the add inputs, read on mount: a reopened review shows what was left there. */
  defaultTyped?: TypedRecipients;
  /** Lets the host count typed recipients, block approval on text that is not one, and keep it. */
  onTypedChange?: (typed: TypedRecipients) => void;
}) {
  const { t } = useTranslation("common");
  const subjectId = useId();
  const typed = useRef(defaultTyped);
  const reportText = (field: "to" | "cc") => (text: string) => {
    typed.current = { ...typed.current, [field]: text };
    onTypedChange?.(typed.current);
  };
  const field = cn(
    // Plain text at rest and in focus; the hover tint is what says "editable".
    "-mx-1 w-[calc(100%+0.5rem)] rounded-[6px] bg-transparent px-1 py-0.5 text-[var(--text-primary)] transition-colors duration-fast ease-out hover:bg-[var(--bg-hover)] focus:bg-transparent",
    NO_RING,
  );
  return (
    <Sheet>
      <Row label={t("workflow.approval.email.to", "To")}>
        <Recipients
          field="to"
          recipients={value.to}
          onChange={(to) => onChange({ ...value, to })}
          defaultText={defaultTyped.to}
          onTextChange={reportText("to")}
        />
      </Row>
      <Row label={t("workflow.approval.email.cc", "Cc")}>
        <Recipients
          field="cc"
          recipients={value.cc}
          onChange={(cc) => onChange({ ...value, cc })}
          defaultText={defaultTyped.cc}
          onTextChange={reportText("cc")}
        />
      </Row>
      <Row label={t("workflow.approval.email.subject", "Subject")} htmlFor={subjectId}>
        {/* A textarea so a long subject wraps and reads in full; it stays one line of text: no line breaks.
            shortcut: grows via field-sizing-content; a browser without it scrolls one row, add a JS autosize if Firefox matters. */}
        <textarea
          id={subjectId}
          rows={1}
          value={value.subject}
          onChange={(e) => onChange({ ...value, subject: e.target.value.replace(/[\r\n]+/g, " ") })}
          onKeyDown={(e) => {
            if (e.key === "Enter") e.preventDefault();
          }}
          className={cn(field, "block resize-none text-body font-semibold field-sizing-content")}
        />
      </Row>
      <div className="flex flex-col gap-3 p-3">
        <textarea
          aria-label={t("workflow.approval.email.body", "Body")}
          value={value.body}
          onChange={(e) => onChange({ ...value, body: e.target.value })}
          rows={Math.max(4, value.body.split("\n").length + 1)}
          className={cn(field, "block max-h-[55vh] min-h-24 resize-none overflow-y-auto text-body field-sizing-content")}
        />
        <Attachments fileIds={value.attachments} resolveFile={resolveFile} onPreview={onPreview} />
      </div>
    </Sheet>
  );
}

/** Attachment names live in earlier steps' outputs; scan them when the steps or the attachment ids change, not per keystroke. */
export function useRunFileResolver(steps: readonly RunStepDetail[], attachments: readonly string[]) {
  // The ids, not the array: an edit or the dialog's own parse hands over a new array of the same UUIDs.
  const ids = attachments.join(" ");
  return useMemo(() => {
    const files = new Map(
      ids
        .split(" ")
        .filter(Boolean)
        .map((id) => [id, findRunFile(steps, id)]),
    );
    return (fileId: string): RunFileRef | null => files.get(fileId) ?? null;
  }, [steps, ids]);
}

/** The email under review, read-only, with its attachment preview; without `onOverriddenChange` the banner is read-only too. */
export function EmailApprovalBody({
  payload,
  steps,
  overridden,
  onOverriddenChange,
}: {
  payload: EmailReview;
  steps: readonly RunStepDetail[];
  overridden?: boolean;
  onOverriddenChange?: (next: boolean) => void;
}) {
  const [preview, setPreview] = useState<FileEntry | null>(null);
  const resolveFile = useRunFileResolver(steps, payload.attachments);
  return (
    <div className="flex flex-col gap-2">
      <EmailReviewSheet
        payload={payload}
        resolveFile={resolveFile}
        onPreview={(file) => setPreview(runFilePreviewEntry(file))}
      />
      <EmailReviewWarning payload={payload} overridden={overridden} onOverriddenChange={onOverriddenChange} />
      {/* The Radix path traps focus in the preview and hands it back to the chip on close. */}
      {preview ? <FilePreviewOverlay file={preview} inDialog onClose={() => setPreview(null)} /> : null}
    </div>
  );
}
