import { useTranslation } from "react-i18next";
import { Link } from "react-router";

import { useTimeZone } from "~/hooks/use-time-zone";
import { formatShortDate } from "~/utils/format";

/**
 * The quiet line under an editor's name field when an unrelated published
 * item already has the name: who published it and when, with a link, early
 * enough that most people pick a different name before they publish.
 */
export function NameInUseHint({
  kind,
  ownedByUser,
  publisher,
  publishedAt,
  href,
}: {
  kind: "agent" | "workflow";
  ownedByUser: boolean;
  publisher: string | null;
  publishedAt: number | null;
  href: string | null;
}) {
  const { t } = useTranslation();
  const timeZone = useTimeZone();
  const date = publishedAt != null ? formatShortDate(publishedAt, timeZone) : null;
  const owner = publisher?.trim() || t("publishIdentity.someone", "Someone");
  let text: string;
  if (ownedByUser) {
    text = date
      ? kind === "agent"
        ? t("publishIdentity.hintOwnAgent", "You published a different agent with this name on {{date}}.", { date })
        : t("publishIdentity.hintOwnWorkflow", "You published a different workflow with this name on {{date}}.", { date })
      : kind === "agent"
        ? t("publishIdentity.hintOwnAgentNoDate", "You published a different agent with this name.")
        : t("publishIdentity.hintOwnWorkflowNoDate", "You published a different workflow with this name.");
  } else {
    text = date
      ? kind === "agent"
        ? t("publishIdentity.hintOtherAgent", "{{owner}} published an agent with this name on {{date}}.", { owner, date })
        : t("publishIdentity.hintOtherWorkflow", "{{owner}} published a workflow with this name on {{date}}.", { owner, date })
      : kind === "agent"
        ? t("publishIdentity.hintOtherAgentNoDate", "{{owner}} published an agent with this name.", { owner })
        : t("publishIdentity.hintOtherWorkflowNoDate", "{{owner}} published a workflow with this name.", { owner });
  }
  return (
    <p className="text-small leading-4 text-[var(--text-muted)]">
      {text}{" "}
      {href ? (
        <Link
          to={href}
          target="_blank"
          rel="noreferrer"
          className="rounded-[3px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)]"
        >
          {t("publishIdentity.seeIt", "See it")}
        </Link>
      ) : null}
    </p>
  );
}
