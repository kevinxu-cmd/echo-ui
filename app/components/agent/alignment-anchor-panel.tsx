import type { ReactNode } from "react";
import * as Lucide from "lucide-react";
import { useTranslation } from "react-i18next";

export interface AlignmentAnchorPanelProps {
  /** For someone who cannot edit the agent: hides the header controls, the error, and the suggestions, and shows the anchors in a plain box. */
  readOnly: boolean;
  /** How many anchors the agent has. The count beside the title is green once it reaches `minAnchors`, and amber below it. */
  count: number;
  /** How many anchors the agent needs before it can be published. */
  minAnchors: number;
  /** Renders the controls at the right of the header, usually a Generate options button. Not shown when `readOnly`. */
  renderGenerateBar: () => ReactNode;
  /** Renders the anchors themselves, usually a field for adding and removing terms. */
  renderChips: () => ReactNode;
  /** A message below the anchors, such as why suggestions could not be generated. Not shown when `readOnly`. */
  error?: ReactNode;
  /** Suggested terms below the anchors, for the reader to add. Not shown when `readOnly`. */
  suggestions?: ReactNode;
}

/**
 * The Alignment step of the agent builder, where you list an agent's alignment
 * anchors: key terms the agent should use, which help Echo check that it
 * stays within the domain you want. The count beside the title shows how many
 * anchors the agent has out of the number it needs to be published: green once
 * there are enough, amber until then.
 *
 * The panel lays out the parts you pass in: the anchors (`renderChips`), the
 * header controls (`renderGenerateBar`), and an optional error and
 * suggestions below the anchors.
 */
export function AlignmentAnchorPanel({
  readOnly,
  count,
  minAnchors,
  renderGenerateBar,
  renderChips,
  error,
  suggestions,
}: AlignmentAnchorPanelProps) {
  const { t } = useTranslation("common");
  const met = count >= minAnchors;

  return (
    <>
      <div
        className="flex h-12 w-full min-w-0 shrink-0 items-center gap-2 border-0 border-b border-solid border-[var(--border-subtle)] px-4 font-[family-name:var(--font-body)]"
      >
        <span
          className="flex size-8 shrink-0 items-center justify-center rounded-[8px] text-[var(--text-primary)]"
          aria-hidden
        >
          <Lucide.Tags className="size-4" strokeWidth={2} />
        </span>
        <span className="flex min-w-0 flex-1 items-center gap-2">
          <span className="shrink-0 text-body font-medium leading-[1.4] text-[var(--text-primary)]">
            {t("agent.alignmentAnchors", "Alignment anchors")}
          </span>
          <span
            className={`inline-flex min-w-[3.25rem] shrink-0 items-center justify-center rounded-md shadow-elevation-0 border border-solid px-[8px] py-[4px] text-small font-medium tabular-nums leading-none ${
              met
                ? "border-[var(--accent-green-tint)] bg-[var(--accent-green-tint)] text-[var(--accent-dark-green)]"
                : "border-[color:color-mix(in_srgb,var(--accent-yellow)_30%,transparent)] bg-[var(--accent-yellow-tint)] text-[var(--accent-dark-yellow)]"
            }`}
            aria-label={t("agent.anchorsRequiredToPublish", "{{count}} of {{min}} alignment anchors required to publish", { count, min: minAnchors })}
          >
            {count} / {minAnchors}
          </span>
        </span>
        {!readOnly ? <span className="flex shrink-0 items-center self-stretch">{renderGenerateBar()}</span> : null}
      </div>

      <p
        className="px-4 pt-3 text-small leading-[1.5] text-[var(--text-secondary)]"
      >
        {t("agent.alignmentAnchorsDesc")}
      </p>

      <div className="flex min-h-0 flex-1 flex-col overflow-hidden px-4 pb-4 pt-3">
        {readOnly ? (
          <div className="min-h-0 flex-1 overflow-y-auto rounded-[10px] bg-[var(--bg-primary)] p-3">
            {renderChips()}
          </div>
        ) : (
          <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto">
            {renderChips()}
            {error}
            {suggestions}
          </div>
        )}
      </div>
    </>
  );
}
