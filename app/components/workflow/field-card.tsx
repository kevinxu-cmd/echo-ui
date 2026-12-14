/**
 * One field card for workflow Input/Output text, in the editor panel and the
 * Run panel alike: the text in a card with Expand and Copy in its top-right
 * corner, a grip along the bottom edge to resize it, and a larger editor in a
 * modal. Editable when `onChange` is given, read-only otherwise.
 *
 * Its title row matches PanelSection's `label` variant, so a field the card
 * titles itself (the Run panel's User message and Output) reads the same as a
 * field a PanelSection titles (the editor's Input and Output format), where
 * `header={false}` leaves the title, fold and reorder to the section.
 */
import { useId, useRef, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Check, ChevronDown, Copy, Maximize2, X } from "lucide-react";
import { Button } from "~/components/ui/atoms/button";
import { Tooltip } from "~/components/ui/molecules/tooltip";
import { Modal, ModalClose, ModalContent, ModalTitle } from "~/components/ui/organisms/modal";
import { cn } from "~/utils/cn";
import { clampFieldHeight, fieldRowsHeight, nudgedFieldHeight } from "~/components/workflow/field-card-model";

const COPIED_RESET_MS = 1500;
/** text-body (14px) at the leading each body uses. */
const EDIT_LINE_HEIGHT_PX = 14 * 1.4;
const READ_LINE_HEIGHT_PX = 14 * 1.5;

// The light shadow lifts the corner actions off the text that scrolls under them.
const CORNER_BUTTON_CLASS =
  "flex shrink-0 cursor-pointer items-center justify-center rounded-[6px] border border-solid border-[var(--border-default)] bg-[var(--bg-primary)] text-[var(--text-secondary)] transition-colors duration-fast ease-out hover:bg-[var(--bg-tertiary)] hover:text-[var(--text-primary)] focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)]";
const CARD_CLASS =
  "relative flex flex-col rounded-[10px] border border-solid border-[var(--border-default)] bg-[var(--bg-primary)] has-[[data-field-body]:focus-visible]:shadow-[var(--shadow-focus)]";
const EDIT_BODY_CLASS =
  "block w-full resize-none overflow-y-auto rounded-[10px] border-0 bg-transparent text-body font-medium leading-[1.4] text-[var(--text-primary)] placeholder:text-[var(--text-disabled)] focus-visible:outline-none";
const READ_BODY_CLASS =
  "overflow-y-auto whitespace-pre-wrap rounded-[10px] text-body font-normal leading-[1.5] text-[var(--text-primary)] [overflow-wrap:anywhere] focus-visible:outline-none";
/** PanelSection's `label` title voice. */
const TITLE_CLASS = "text-small font-medium leading-[1.25] text-[var(--text-muted)] [font-variation-settings:'opsz'_14]";

export type WorkflowFieldCardProps = {
  label: string;
  value: string;
  /** Present for an editable field; without it the value is read-only. */
  onChange?: (value: string) => void;
  placeholder?: string;
  /** Id of the field body, for a PanelSection's `labelFor`. */
  id?: string;
  /** false when a PanelSection already titles and folds the field. */
  header?: boolean;
  /** After the title in the card's own header, such as an item count. */
  badge?: ReactNode;
  /** Lines shown while empty (editable only) and the most the text grows to. */
  minRows?: number;
  maxRows: number;
  /** Shown after the title in the larger editor, such as the agent's name. */
  context?: string;
  required?: boolean;
  invalid?: boolean;
  describedBy?: string;
  className?: string;
  /** Rendered under the card, such as a hint. */
  children?: ReactNode;
};

export function WorkflowFieldCard({
  label,
  value,
  onChange,
  placeholder,
  id,
  header = true,
  badge,
  minRows,
  maxRows,
  context,
  required,
  invalid,
  describedBy,
  className,
  children,
}: WorkflowFieldCardProps) {
  const { t } = useTranslation("common");
  const generatedId = useId();
  const bodyId = id ?? `field-${generatedId}`;
  const labelId = `${bodyId}-label`;
  const panelId = `${bodyId}-panel`;
  const editable = onChange != null;
  const lineHeight = editable ? EDIT_LINE_HEIGHT_PX : READ_LINE_HEIGHT_PX;
  const autoMin = editable && minRows != null ? fieldRowsHeight(minRows, lineHeight) : undefined;
  const autoMax = fieldRowsHeight(maxRows, lineHeight);

  const [open, setOpen] = useState(true);
  const [expanded, setExpanded] = useState(false);
  const [copied, setCopied] = useState(false);
  // null = grow with the text; a number = the height someone dragged it to.
  const [height, setHeight] = useState<number | null>(null);
  const [dragging, setDragging] = useState(false);
  const copyTimer = useRef<number | undefined>(undefined);
  const bodyRef = useRef<HTMLTextAreaElement & HTMLDivElement>(null);
  const dialogBodyRef = useRef<HTMLTextAreaElement & HTMLDivElement>(null);
  const drag = useRef<{ y: number; h: number } | null>(null);

  const currentHeight = () => height ?? bodyRef.current?.offsetHeight ?? autoMin ?? autoMax;

  function copy() {
    void navigator.clipboard
      ?.writeText(value)
      .then(() => {
        setCopied(true);
        window.clearTimeout(copyTimer.current);
        copyTimer.current = window.setTimeout(() => setCopied(false), COPIED_RESET_MS);
      })
      .catch(() => {});
  }

  function endDrag() {
    drag.current = null;
    setDragging(false);
  }

  const sizeStyle = height != null ? { height } : { minHeight: autoMin, maxHeight: autoMax };
  const empty = value.length === 0;
  const emptyText = <span className="text-[var(--text-disabled)]">{t("workflow.empty", "(empty)")}</span>;

  const copyButton = (size: "sm" | "md") => (
    <Tooltip label={copied ? t("workflow.copied", "Copied") : t("workflow.copy", "Copy")}>
      <button
        type="button"
        onClick={copy}
        aria-label={copied ? t("workflow.copied", "Copied") : t("workflow.field.copyAria", "Copy {{label}}", { label })}
        className={cn(CORNER_BUTTON_CLASS, size === "sm" ? "size-6 shadow-[0_1px_2px_var(--elevation-1)]" : "size-7")}
      >
        {copied ? (
          <Check className="size-3.5 text-[var(--accent-green)]" strokeWidth={2} aria-hidden />
        ) : (
          <Copy className="size-3.5" strokeWidth={2} aria-hidden />
        )}
      </button>
    </Tooltip>
  );

  const card = (
    <div
      className={CARD_CLASS}
      style={invalid ? { borderColor: "color-mix(in srgb, var(--accent-red) 45%, transparent)" } : undefined}
    >
      {/* The fade on the left lets text slide under the actions instead of being sliced at their edge. */}
      <div className="absolute right-1.5 top-1.5 z-[1] flex items-center gap-1 rounded-[6px] bg-[var(--bg-primary)] before:pointer-events-none before:absolute before:inset-y-0 before:right-full before:w-3 before:bg-linear-to-r before:from-transparent before:to-[var(--bg-primary)] before:content-['']">
        <Tooltip label={t("workflow.expand", "Expand")}>
          <button
            type="button"
            onClick={() => setExpanded(true)}
            aria-label={t("workflow.field.expandAria", "Expand {{label}}", { label })}
            className={cn(CORNER_BUTTON_CLASS, "size-6 shadow-[0_1px_2px_var(--elevation-1)]")}
          >
            <Maximize2 className="size-3.5" strokeWidth={2} aria-hidden />
          </button>
        </Tooltip>
        {copyButton("sm")}
      </div>
      {editable ? (
        <textarea
          ref={bodyRef}
          id={bodyId}
          data-field-body
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          required={required}
          aria-required={required}
          aria-invalid={invalid || undefined}
          aria-describedby={describedBy}
          className={cn(EDIT_BODY_CLASS, "px-2.5 pb-4 pt-2", height != null ? "field-sizing-fixed" : "field-sizing-content")}
          style={sizeStyle}
        />
      ) : (
        <div
          ref={bodyRef}
          id={bodyId}
          data-field-body
          role="region"
          tabIndex={0}
          aria-labelledby={labelId}
          aria-describedby={describedBy}
          className={cn(READ_BODY_CLASS, "px-2.5 pb-4 pt-2")}
          style={sizeStyle}
        >
          {empty ? emptyText : value}
        </div>
      )}
      <Tooltip label={t("workflow.field.resizeHint", "Drag to resize. Double-click to fit the text.")} side="bottom">
        <button
          type="button"
          data-active={dragging}
          aria-label={t("workflow.field.resizeAria", "Resize {{label}}. Arrow keys change the height.", { label })}
          onPointerDown={(e) => {
            e.preventDefault();
            e.currentTarget.setPointerCapture(e.pointerId);
            drag.current = { y: e.clientY, h: currentHeight() };
            setDragging(true);
          }}
          onPointerMove={(e) => {
            const d = drag.current;
            if (d == null) return;
            setHeight(clampFieldHeight(d.h + e.clientY - d.y));
          }}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
          onDoubleClick={() => setHeight(null)}
          onKeyDown={(e) => {
            const next = nudgedFieldHeight(currentHeight(), e.key, e.shiftKey);
            if (next == null) return;
            e.preventDefault();
            setHeight(next);
          }}
          className="group absolute inset-x-0 bottom-0 z-[1] flex h-3.5 cursor-ns-resize touch-none items-center justify-center rounded-b-[10px] before:absolute before:inset-x-0 before:-inset-y-1 before:content-[''] focus-visible:outline-none"
        >
          <span className="block h-1 w-8 rounded-full bg-[var(--text-disabled)] shadow-[0_0_0_3px_var(--bg-primary)] transition-[width,background-color] duration-fast ease-out group-hover:w-11 group-hover:bg-[var(--text-secondary)] group-focus-visible:w-11 group-focus-visible:bg-[var(--accent-blue)] group-data-[active=true]:w-11 group-data-[active=true]:bg-[var(--text-secondary)] motion-reduce:transition-none" />
        </button>
      </Tooltip>
    </div>
  );

  return (
    <div className={cn("flex min-w-0 flex-col gap-1", className)}>
      {header ? (
        <div className="flex min-w-0 items-center gap-1.5">
          {/* The accordion pattern PanelSection uses: a heading wrapping its disclosure button. */}
          <h4 className={cn("m-0 flex min-w-0 items-center gap-1", TITLE_CLASS)}>
            {editable ? (
              <label id={labelId} htmlFor={bodyId} className="min-w-0 truncate">
                {label}
              </label>
            ) : (
              <span id={labelId} className="min-w-0 truncate">
                {label}
              </span>
            )}
            <button
              type="button"
              aria-label={t("panel.sectionToggle", "{{label}} section", { label })}
              aria-expanded={open}
              aria-controls={panelId}
              onClick={() => setOpen((prev) => !prev)}
              className="-m-[4px] flex size-[20px] shrink-0 cursor-pointer items-center justify-center rounded-[4px] border-0 bg-transparent p-[4px] text-inherit transition-colors duration-base ease-out hover:text-[var(--text-secondary)] focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)]"
            >
              <ChevronDown
                className={cn(
                  "size-3 shrink-0 transition-transform duration-base ease-out motion-reduce:transition-none",
                  !open && "-rotate-90",
                )}
                strokeWidth={2}
                aria-hidden
              />
            </button>
          </h4>
          {badge}
        </div>
      ) : null}
      <div id={panelId} hidden={!open} className="flex min-w-0 flex-col gap-1">
        {card}
        {children}
      </div>

      <Modal open={expanded} onOpenChange={setExpanded}>
        <ModalContent
          size="lg"
          hideClose
          onOpenAutoFocus={(e) => {
            e.preventDefault();
            dialogBodyRef.current?.focus();
          }}
          className="flex h-[min(680px,calc(100dvh-64px))] flex-col gap-2.5 p-4"
        >
          <div className="flex items-center gap-2">
            <ModalTitle className="shrink-0">{label}</ModalTitle>
            <span className="min-w-0 flex-1 truncate text-small font-medium text-[var(--text-muted)]">{context}</span>
            <ModalClose asChild>
              <Button variant="outline" size="icon" className="size-8" aria-label={t("workflow.field.closeEditor", "Close editor")}>
                <X className="size-4" strokeWidth={2} aria-hidden />
              </Button>
            </ModalClose>
          </div>
          <div className={cn(CARD_CLASS, "min-h-0 flex-1")}>
            <div className="absolute right-2 top-2 z-[1] flex">{copyButton("md")}</div>
            {editable ? (
              <textarea
                ref={dialogBodyRef}
                data-field-body
                aria-label={label}
                value={value}
                onChange={(e) => onChange(e.target.value)}
                placeholder={placeholder}
                className={cn(EDIT_BODY_CLASS, "h-full min-h-0 flex-1 pb-3.5 pl-3.5 pr-12 pt-3 leading-[1.55]")}
              />
            ) : (
              <div
                ref={dialogBodyRef}
                data-field-body
                role="region"
                tabIndex={0}
                aria-label={label}
                className={cn(READ_BODY_CLASS, "min-h-0 flex-1 pb-3.5 pl-3.5 pr-12 pt-3 leading-[1.55]")}
              >
                {empty ? emptyText : value}
              </div>
            )}
          </div>
          <div className="flex items-center justify-between gap-3">
            <span className="text-small font-medium text-[var(--text-muted)]">{t("workflow.field.escToClose", "Esc to close")}</span>
            <ModalClose asChild>
              <Button size="sm">{t("workflow.done", "Done")}</Button>
            </ModalClose>
          </div>
        </ModalContent>
      </Modal>
    </div>
  );
}
