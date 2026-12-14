import { useContext, useId, type ComponentPropsWithoutRef, type ReactNode } from "react";
import { ChevronDown, ChevronsUpDown } from "lucide-react";
import { useTranslation } from "react-i18next";

import { Tooltip } from "~/components/ui/molecules/tooltip";
import { cn } from "~/utils/cn";

import { PanelSectionSlotContext } from "./panel-sections";

/**
 * `kicker` is the 11px uppercase micro-label the overview panels use; `label`
 * is the 12px field-label voice of the node inspectors, whose sections were
 * drawn to their own Figma frames and keep that spacing.
 */
type PanelSectionVariant = "kicker" | "label";

/** The section's own gap is the title-to-body space, one 6px rhythm in every panel. */
const SECTION_CLASS: Record<PanelSectionVariant, string> = {
  kicker: "flex shrink-0 flex-col gap-1.5 border-b border-solid border-[var(--border-subtle)] px-4 py-3",
  label: "flex shrink-0 flex-col gap-1.5 border-b border-solid border-[var(--border-subtle)] px-4 pb-[13px] pt-3",
};

const TITLE_CLASS: Record<PanelSectionVariant, string> = {
  kicker: "text-[11px] font-medium uppercase tracking-wide text-[var(--text-muted)]",
  label: "text-small font-medium leading-[1.25] text-[var(--text-muted)] [font-variation-settings:'opsz'_14]",
};

const BODY_CLASS: Record<PanelSectionVariant, string> = {
  kicker: "flex min-w-0 flex-col gap-2",
  label: "flex min-w-0 flex-col gap-1",
};

export function PanelSection({
  label,
  labelTitle,
  labelFor,
  adornment,
  trailing,
  variant = "kicker",
  gapClassName,
  children,
  className,
  ...rest
}: {
  label?: string;
  labelTitle?: string;
  /**
   * Id of the field this section exists to edit. The title then stays that
   * field's `<label>` - clicking it focuses the field, as it always has - and
   * only the chevron folds the section.
   */
  labelFor?: string;
  /** Sits right after the title and its chevron, e.g. a "Required" or "3/5 on" chip. */
  adornment?: ReactNode;
  /** Right-aligned in the title row. Hidden while the section is collapsed: it acts on the body. */
  trailing?: ReactNode;
  variant?: PanelSectionVariant;
  /** Row spacing override (`gap-*`) between body rows; the title-to-body gap stays fixed. */
  gapClassName?: string;
  children: ReactNode;
  className?: string;
} & Omit<ComponentPropsWithoutRef<"section">, "className" | "children">) {
  const slot = useContext(PanelSectionSlotContext);
  const { t } = useTranslation("common");
  const bodyId = useId();

  if (slot == null || !label) {
    const kicker = label ? (
      <Tooltip label={labelTitle}>
        <h3 className={TITLE_CLASS[variant]}>
          {labelFor ? <label htmlFor={labelFor}>{label}</label> : label}
        </h3>
      </Tooltip>
    ) : null;
    return (
      // No title: the section is all body, so it takes the body's row rhythm.
      <section
        {...rest}
        className={cn(SECTION_CLASS[variant], kicker == null && [BODY_CLASS[variant], gapClassName], className)}
      >
        {kicker != null ? (
          trailing != null || adornment != null ? (
            <div className="flex items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-1.5">
                {kicker}
                {adornment}
              </div>
              {trailing}
            </div>
          ) : (
            kicker
          )
        ) : null}
        {kicker != null ? <div className={cn(BODY_CLASS[variant], gapClassName)}>{children}</div> : children}
      </section>
    );
  }

  slot.registerLabel(label);
  const { collapsed, handleProps, dragging } = slot;
  const chevron = (
    <ChevronDown
      className={cn(
        "size-3 shrink-0 transition-transform duration-base ease-out motion-reduce:transition-none",
        collapsed && "-rotate-90",
      )}
      strokeWidth={2}
      aria-hidden
    />
  );

  return (
    // Not named after its heading: a named <section> is a region landmark, and a
    // panel of them would bury the page's real landmarks. The h3 is the way in.
    <section
      {...rest}
      {...slot.attrs}
      className={cn(
        "group/panel-section",
        SECTION_CLASS[variant],
        // Lifted while carried: the sections it passes are translated under it,
        // so it needs its own paint and a stacking order above theirs.
        dragging && "relative z-10 bg-[var(--bg-primary)] shadow-elevation-2",
        className,
      )}
    >
      <div className="flex min-w-0 items-center gap-1.5">
        {/* The accordion pattern: a heading wrapping its disclosure button, so
            the title is both what a screen reader navigates by and what toggles. */}
        {labelFor ? (
          <h3 className={cn("m-0 flex min-w-0 items-center gap-1", TITLE_CLASS[variant])}>
            <Tooltip label={labelTitle}>
              <label htmlFor={labelFor} className="min-w-0 truncate">
                {label}
              </label>
            </Tooltip>
            <button
              type="button"
              aria-label={t("panel.sectionToggle", "{{label}} section", { label })}
              aria-expanded={!collapsed}
              aria-controls={bodyId}
              onClick={slot.onToggle}
              className="-m-[4px] flex size-[20px] shrink-0 cursor-pointer items-center justify-center rounded-[4px] border-0 bg-transparent p-[4px] text-inherit transition-colors duration-base ease-out hover:text-[var(--text-secondary)] focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)]"
            >
              {chevron}
            </button>
          </h3>
        ) : (
          <h3 className="m-0 flex min-w-0">
            <Tooltip label={labelTitle}>
              <button
                type="button"
                aria-expanded={!collapsed}
                aria-controls={bodyId}
                onClick={slot.onToggle}
                className={cn(
                  TITLE_CLASS[variant],
                  "-mx-1 flex min-w-0 cursor-pointer items-center gap-1 rounded-[4px] border-0 bg-transparent px-1 text-left transition-colors duration-base ease-out hover:text-[var(--text-secondary)] focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)]",
                )}
              >
                <span className="min-w-0 truncate">{label}</span>
                {chevron}
              </button>
            </Tooltip>
          </h3>
        )}
        {adornment}
        <div className="ml-auto flex shrink-0 items-center gap-2">
          {collapsed ? null : trailing}
          {handleProps != null ? (
            <Tooltip label={t("panel.dragToMove", "Drag to move {{label}}", { label })} delayDuration={500}>
              <button
                type="button"
                aria-label={t(
                  "panel.reorderSection",
                  "Reorder {{label}}. Press the up and down arrow keys to move it.",
                  { label },
                )}
                {...handleProps}
                className={cn(
                  // 20px target around the 12px glyph; the negative margin gives
                  // the difference back so the title row keeps its height.
                  "-m-[4px] flex size-[20px] shrink-0 touch-none items-center justify-center rounded-[4px] border-0 bg-transparent p-[4px]",
                  "cursor-grab text-[var(--text-muted)] opacity-0 transition-[opacity,color] duration-base ease-out hover:text-[var(--text-secondary)]",
                  "focus-visible:opacity-100 focus-visible:shadow-[var(--shadow-focus)] focus-visible:outline-none",
                  "group-hover/panel-section:opacity-100",
                  // Nothing hovers on a touch screen, so the affordance cannot be spent on hover there.
                  "[@media(hover:none)]:opacity-100",
                  dragging && "cursor-grabbing text-[var(--text-secondary)] opacity-100",
                )}
              >
                <ChevronsUpDown className="size-3" strokeWidth={2} aria-hidden />
              </button>
            </Tooltip>
          ) : null}
        </div>
      </div>
      <div id={bodyId} hidden={collapsed} className={cn(BODY_CLASS[variant], gapClassName)}>
        {/* A section nested in this body is its own, static section. */}
        <PanelSectionSlotContext.Provider value={null}>{children}</PanelSectionSlotContext.Provider>
      </div>
    </section>
  );
}

export function KeyValueList({ rows }: { rows: { label: string; value: ReactNode }[] }) {
  return (
    <dl className="grid grid-cols-[1fr_auto] gap-x-3 gap-y-1.5 text-small">
      {rows.map((r) => (
        <div key={r.label} className="contents">
          <dt className="text-[var(--text-muted)]">{r.label}</dt>
          <dd className="m-0 text-right font-medium tabular-nums text-[var(--text-primary)]">{r.value}</dd>
        </div>
      ))}
    </dl>
  );
}
