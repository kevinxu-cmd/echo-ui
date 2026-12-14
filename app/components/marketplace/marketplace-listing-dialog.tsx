import { useEffect, useMemo, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import * as Lucide from "lucide-react";

import { Button } from "~/components/ui/atoms/button";
import { Checkbox } from "~/components/ui/atoms/checkbox";
import { Callout } from "~/components/ui/molecules/callout";
import {
  Modal,
  ModalBody,
  ModalContent,
  ModalDescription,
  ModalFooter,
  ModalHeader,
  ModalTitle,
} from "~/components/ui/organisms/modal";
import {
  blockingFindings,
  isBlockingFinding,
  reviewListing,
  type LeakFinding,
  type ListableKind,
  type ReviewableSource,
} from "~/lib/marketplace-listing";
import { cn } from "~/utils/cn";

/**
 * Confirms listing a published agent or workflow: it changes who can see it and
 * nothing else. The findings are the point - a frozen snapshot carries its prompt,
 * and prompts name people, inboxes and internal hosts.
 */
export type ListingDialogTarget = {
  id: string;
  kind: ListableKind;
  /** The workspace's own name for it, which the catalog also uses. */
  name: string;
  /** Everything that would leave the workspace, for the review step. */
  sources: ReviewableSource[];
};

/**
 * A refusal from the server, shown where the person still has the form.
 *
 * Every one of these arrives after the review step said yes, so none of them
 * may close the dialog: a 403 says this is not your build to list, a 400 is the
 * server's own leak refusal and is final, a 409 says a workflow's agents are
 * not listed yet. The caller supplies `action` when there is something to press
 * about it.
 */
export type ListingSubmitError = {
  message: string;
  action?: ReactNode;
};

export type MarketplaceListingDialogProps = {
  open: boolean;
  target: ListingDialogTarget | null;
  /** True while the POST is in flight. Dismissal is disabled: it cannot be cancelled. */
  listing?: boolean;
  /**
   * The last refusal, or null. Listing is gated by the creator of the build
   * rather than by a role, and that is not a fact this side can know, so the
   * action is always offered and the server's answer is rendered here.
   */
  error?: ListingSubmitError | null;
  onSubmit: () => void;
  onCancel: () => void;
};

export function MarketplaceListingDialog({
  open,
  target,
  listing = false,
  error = null,
  onSubmit,
  onCancel,
}: MarketplaceListingDialogProps) {
  const { t } = useTranslation();
  const [acknowledged, setAcknowledged] = useState<Set<string>>(() => new Set());
  // The caller clears its target as it closes; keep drawing the last one while
  // the exit motion plays, so the dialog does not empty out on its way out.
  const [shown, setShown] = useState(target);
  if (target != null && target !== shown) setShown(target);

  // Seeding on the target rather than on `open` so re-opening the dialog on a
  // different row cannot inherit the last row's copy. An already-listed item
  // arrives with its own copy, which is what makes this the edit flow too.
  useEffect(() => {
    if (!open || target == null) return;
    setAcknowledged(new Set());
  }, [open, target]);

  // Keyed on the target rather than on the form: it scans the build, which does
  // not change while the name is being typed.
  const findings = useMemo(() => (shown ? reviewListing(shown.sources) : []), [shown]);
  const blocking = useMemo(() => blockingFindings(findings), [findings]);
  const needsAcknowledgement = useMemo(
    // Tested by kind rather than by membership of `blocking`, which happened to
    // work only because both arrays hold the same object references. That is
    // true today and is not a property worth depending on.
    () => findings.filter((finding) => !isBlockingFinding(finding)),
    [findings],
  );

  const allAcknowledged = needsAcknowledgement.every((finding) => acknowledged.has(findingKey(finding)));
  const canSubmit = blocking.length === 0 && allAcknowledged;

  return (
    <Modal
      open={open && target != null}
      onOpenChange={(next) => {
        if (!next) onCancel();
      }}
    >
      {shown ? (
        <ModalContent size="md" busy={listing}>
          <ModalHeader icon={Lucide.Store}>
            <ModalTitle>{t("marketplace.listing.title")}</ModalTitle>
            {/*
              Says what listing does and, just as importantly, what it does not:
              the snapshot is already frozen, so this changes who can see it and
              nothing else. Somebody who thinks this might also deploy or run
              something is somebody who will not press the button.
            */}
            <ModalDescription>
              {t("marketplace.listing.description", { noun: t(`marketplace.noun.${shown.kind}`) })}
            </ModalDescription>
          </ModalHeader>

          <ModalBody className="flex flex-col gap-3">
            <ReviewStep
              noun={t(`marketplace.noun.${shown.kind}`)}
              findings={findings}
              blocking={blocking}
              acknowledged={acknowledged}
              onToggle={(finding) =>
                setAcknowledged((current) => {
                  const next = new Set(current);
                  const key = findingKey(finding);
                  if (next.has(key)) next.delete(key);
                  else next.add(key);
                  return next;
                })
              }
            />
            {error ? (
              <Callout tone="danger" action={error.action}>
                {error.message}
              </Callout>
            ) : null}
          </ModalBody>

          <ModalFooter divider={false} className="pt-4">
            <Button variant="secondary" onClick={onCancel} disabled={listing}>
              {t("common.cancel")}
            </Button>
            <Button onClick={onSubmit} disabled={!canSubmit} isLoading={listing}>
              {t("marketplace.listing.submit")}
            </Button>
          </ModalFooter>
        </ModalContent>
      ) : null}
    </Modal>
  );
}

/** Stable per finding, so acknowledging one does not acknowledge its twin. */
function findingKey(finding: LeakFinding): string {
  return `${finding.kind}:${finding.source}:${finding.match}`;
}

function ReviewStep({
  noun,
  findings,
  blocking,
  acknowledged,
  onToggle,
}: {
  noun: string;
  findings: LeakFinding[];
  blocking: LeakFinding[];
  acknowledged: Set<string>;
  onToggle: (finding: LeakFinding) => void;
}) {
  const { t } = useTranslation();
  if (findings.length === 0) {
    return (
      <div className="flex flex-col items-center gap-2 rounded-[10px] border border-dashed border-border-subtle px-6 py-8 text-center">
        <Lucide.ShieldCheck className="size-6 text-[var(--text-muted)]" strokeWidth={1.4} absoluteStrokeWidth aria-hidden />
        <p className="m-0 text-body text-[var(--text-secondary)]">{t("marketplace.listing.clean", { noun })}</p>
        <p className="m-0 text-small text-[var(--text-muted)]">{t("marketplace.listing.cleanHint")}</p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3 pb-1">
      <p className="m-0 text-small text-[var(--text-secondary)]">{t("marketplace.listing.intro", { noun })}</p>

      {blocking.length > 0 ? (
        <Callout
          tone="danger"
          icon={<Lucide.ShieldAlert />}
          title={t("marketplace.listing.blockedTitle")}
          // The finding rows below draw a 16px icon 10px from their text; match them so both columns line up.
          className="gap-2.5 [&>[data-callout-icon]>svg]:size-4"
        >
          {t("marketplace.listing.blockedBody", { noun })}
        </Callout>
      ) : null}

      <ul className="m-0 flex list-none flex-col gap-2 p-0">
        {findings.map((finding) => {
          const key = findingKey(finding);
          const isBlocking = isBlockingFinding(finding);
          const checked = acknowledged.has(key);
          return (
            <li
              key={key}
              className={cn(
                "rounded-[10px] border border-solid px-3 py-2.5",
                // The blocking banner's border, so a blocked row reads as part of it.
                isBlocking
                  ? "border-[color:color-mix(in_srgb,var(--accent-red)_30%,transparent)] bg-[var(--accent-red-tint)]"
                  : "border-border-subtle bg-[var(--bg-secondary)]",
              )}
            >
              <label className={cn("flex gap-2.5", isBlocking ? "cursor-default" : "cursor-pointer")}>
                {isBlocking ? (
                  <Lucide.ShieldAlert
                    className="mt-0.5 size-4 shrink-0 text-[var(--accent-red)]"
                    strokeWidth={2}
                    aria-hidden
                  />
                ) : (
                  <Checkbox checked={checked} onChange={() => onToggle(finding)} className="mt-0.5" />
                )}
                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-baseline gap-x-2">
                    <span className="text-small font-medium text-[var(--text-primary)]">
                      {t(`marketplace.leak.${finding.kind}`)}
                    </span>
                    <span className="text-small text-[var(--text-muted)]">{finding.source}</span>
                  </span>
                  <code className="mt-1 block max-w-full truncate rounded-[6px] bg-[var(--bg-tertiary)] px-1.5 py-0.5 font-mono text-small text-[var(--text-primary)]">
                    {finding.match}
                  </code>
                  <span className="mt-1 block text-small text-[var(--text-secondary)]">
                    {t(`marketplace.leakHint.${finding.kind}`)}
                  </span>
                  {!isBlocking ? (
                    <span className="mt-1 block text-small text-[var(--text-muted)]">
                      {checked ? t("marketplace.listing.acknowledged") : t("marketplace.listing.acknowledge")}
                    </span>
                  ) : null}
                </span>
              </label>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
