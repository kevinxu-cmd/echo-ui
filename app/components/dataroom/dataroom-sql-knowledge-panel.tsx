import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { BookCheck, Trash2, X } from "lucide-react";
import { ConfirmDialog } from "~/components/ui/organisms/confirm-dialog";
import { toast } from "~/components/ui/organisms/toaster";
import type { VerifiedQuery } from "~/lib/sql-knowledge.server";
import { useScrollFade } from "~/lib/use-scroll-fade";

const PANEL_WIDTH = 360;
const PANEL_GAP = 4;

const ICON_BUTTON =
  "flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-[8px] text-[var(--text-secondary)] transition-colors duration-fast ease-out hover:bg-[var(--bg-tertiary)] hover:text-[var(--text-primary)] focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)]";

type PendingDelete = { id: string; label: string };

async function postSqlKnowledge(body: Record<string, unknown>): Promise<{ ok?: boolean; error?: string }> {
  const res = await fetch("/api/sql-knowledge", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  return (await res.json()) as { ok?: boolean; error?: string };
}

export function DataroomSqlKnowledgePanel({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t, i18n } = useTranslation("common");
  const scrollFade = useScrollFade<HTMLDivElement>();
  const [queries, setQueries] = useState<VerifiedQuery[]>([]);
  const [pendingDelete, setPendingDelete] = useState<PendingDelete | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/sql-knowledge");
      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        verifiedQueries?: VerifiedQuery[];
      };
      if (!data.ok) {
        toast.error(data.error ?? t("dataroom.sqlKnowledge.loadFailed"));
        return;
      }
      setQueries(data.verifiedQueries ?? []);
    } catch {
      toast.error(t("dataroom.sqlKnowledge.loadFailed"));
    }
  }, [t]);

  useEffect(() => {
    if (open) void load();
  }, [open, load]);

  const mutate = async (body: Record<string, unknown>, success: string) => {
    try {
      const data = await postSqlKnowledge(body);
      if (!data.ok) {
        toast.error(data.error ?? t("dataroom.sqlKnowledge.saveFailed"));
        return false;
      }
      toast.success(success);
      await load();
      return true;
    } catch {
      toast.error(t("dataroom.sqlKnowledge.saveFailed"));
      return false;
    }
  };

  const confirmDelete = (target: PendingDelete) => {
    void mutate(
      { _action: "delete-verified", id: target.id },
      t("dataroom.sqlKnowledge.deleted"),
    );
  };

  const sourceLabel = (source: VerifiedQuery["source"]) =>
    source === "chat"
      ? t("dataroom.sqlKnowledge.sourceChat")
      : source === "workflow_run"
        ? t("dataroom.sqlKnowledge.sourceWorkflowRun")
        : t("dataroom.sqlKnowledge.sourceSeed");

  return (
    <aside
      aria-label={t("dataroom.sqlKnowledge.title")}
      aria-hidden={!open}
      className="h-full shrink-0 overflow-hidden transition-[width] duration-slow ease-standard"
      style={{ width: open ? PANEL_WIDTH + PANEL_GAP : 0 }}
    >
      <div
        className="flex h-full flex-col overflow-hidden rounded-[12px] border border-solid border-[var(--bg-tertiary)] bg-[var(--bg-primary)]"
        style={{ width: PANEL_WIDTH, marginLeft: PANEL_GAP }}
      >
        <div className="box-border flex h-[48px] shrink-0 items-center justify-between gap-2 border-b border-solid border-[var(--bg-tertiary)] px-4">
          <p className="flex items-center gap-2 text-small font-medium text-[var(--text-primary)]">
            <BookCheck className="size-4 shrink-0 text-[var(--text-secondary)]" strokeWidth={2} aria-hidden />
            {t("dataroom.sqlKnowledge.title")}
          </p>
          <button
            type="button"
            aria-label={t("dataroom.sqlKnowledge.close")}
            onClick={onClose}
            className={ICON_BUTTON}
          >
            <X className="size-4" strokeWidth={2} aria-hidden />
          </button>
        </div>

        <div
          ref={scrollFade.ref}
          style={scrollFade.style}
          className="flex min-h-0 flex-1 flex-col gap-6 overflow-y-auto p-4"
        >
          <section className="flex flex-col gap-3">
            <div>
              <p className="text-small font-medium text-[var(--text-primary)]">
                {t("dataroom.sqlKnowledge.verifiedQueries")}
              </p>
              <p className="text-small leading-4 text-[var(--text-muted)]">
                {t("dataroom.sqlKnowledge.verifiedQueriesDesc")}
              </p>
            </div>
            {queries.length === 0 ? (
              <p className="text-small text-[var(--text-muted)]">{t("dataroom.sqlKnowledge.noVerifiedQueries")}</p>
            ) : (
              <ul className="flex flex-col gap-2">
                {queries.map((query) => (
                  <li
                    key={query.id}
                    className="flex flex-col gap-1.5 rounded-[10px] border border-solid border-[var(--bg-tertiary)] bg-[var(--bg-secondary)] px-3 py-2.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className="min-w-0 text-small font-medium text-[var(--text-primary)]">{query.question}</p>
                      {query.can_delete ? (
                        <button
                          type="button"
                          aria-label={t("common.delete")}
                          className={ICON_BUTTON}
                          onClick={() => setPendingDelete({ id: query.id, label: query.question })}
                        >
                          <Trash2 className="size-3.5" strokeWidth={2} aria-hidden />
                        </button>
                      ) : null}
                    </div>
                    <details className="group">
                      <summary className="cursor-pointer truncate font-mono text-small text-[var(--text-secondary)] group-open:hidden">
                        {query.sql}
                      </summary>
                      <pre className="max-h-48 overflow-auto whitespace-pre-wrap break-words font-mono text-small text-[var(--text-secondary)]">
                        {query.sql}
                      </pre>
                    </details>
                    <p className="text-small text-[var(--text-muted)]">
                      {sourceLabel(query.source)} · {new Date(query.created_at).toLocaleDateString(i18n.language)}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>

      <ConfirmDialog
        open={pendingDelete != null}
        onOpenChange={(open) => {
          if (!open) setPendingDelete(null);
        }}
        tone="destructive"
        size="sm"
        onConfirm={() => {
          if (pendingDelete) confirmDelete(pendingDelete);
        }}
        title={t("dataroom.sqlKnowledge.deleteQueryTitle")}
        description={t("dataroom.sqlKnowledge.deleteDesc", { name: pendingDelete?.label ?? "" })}
        confirmLabel={t("common.delete")}
      />
    </aside>
  );
}
