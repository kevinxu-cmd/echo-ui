/**
 * Per-resource RAG settings: chunking and embedding fields.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Save, SlidersHorizontal } from "lucide-react";
import {
  RAG_EMBEDDING_PROVIDERS,
  findEmbeddingCatalogModel,
  normalizeRagEmbeddingSettings,
  type RagConfig,
  type RagSettings,
} from "~/components/dataroom/dataroom-data";
import { Button } from "~/components/ui/atoms/button";
import { Field } from "~/components/ui/molecules/field";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "~/components/ui/molecules/select";
import type { LiteLLMModelOption } from "~/utils/models";
import { Tooltip } from "~/components/ui/molecules/tooltip";
import { isImeComposing } from "~/lib/keyboard";

/**
 * An embedding model the settings offer: its id, display label, and provider.
 *
 * A named type of its own rather than a plain alias: a plain alias keeps the
 * source type's name, and this one is what the props table prints. The quick
 * view imports it too.
 */
export type EmbeddingModelOption = Pick<LiteLLMModelOption, keyof LiteLLMModelOption>;

type RagSettingsProps = {
  config: RagConfig;
  /**
   * The embedding models to offer, each with an id, a display label, and a
   * provider. The reader picks a provider, then a model. An empty list falls
   * back to a built-in list of providers and models.
   */
  embeddingModels: EmbeddingModelOption[];
  onSave: (next: RagConfig) => RagConfig | null | void | Promise<RagConfig | null | void>;
  saving?: boolean;
};

function ragConfigsEqual(a: RagConfig, b: RagConfig): boolean {
  return (
    a.settings.chunking_method === b.settings.chunking_method &&
    a.settings.target_tokens === b.settings.target_tokens &&
    a.settings.overlap_tokens === b.settings.overlap_tokens &&
    a.settings.embedding_provider === b.settings.embedding_provider &&
    a.settings.embedding_model === b.settings.embedding_model
  );
}

function clampRangeValue(raw: number, min: number, max: number, step: number): number {
  if (!Number.isFinite(raw)) return min;
  let next = raw;
  if (step >= 1) {
    next = Math.round(next);
  } else {
    const decimals = String(step).includes(".") ? (String(step).split(".")[1]?.length ?? 0) : 0;
    next = Math.round(next / step) * step;
    next = Number(next.toFixed(decimals));
  }
  return Math.min(max, Math.max(min, next));
}

function RangeField({
  label,
  hint,
  min,
  max,
  step = 1,
  value,
  display,
  editPrefix,
  editDecimals,
  disabled,
  disabledHint,
  onChange,
}: {
  label: string;
  hint: string;
  min: number;
  max: number;
  step?: number;
  value: number;
  display: string;
  /** Fixed prefix shown while typing (e.g. BM in BM25). */
  editPrefix?: string;
  /** Decimal places for the inline editor; defaults to integer. */
  editDecimals?: number;
  disabled?: boolean;
  disabledHint?: string;
  onChange: (value: number) => void;
}) {
  const { t } = useTranslation("common");
  const inputRef = useRef<HTMLInputElement>(null);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");

  useEffect(() => {
    if (editing) inputRef.current?.select();
  }, [editing]);

  const formatEditValue = (next: number) =>
    editDecimals !== undefined ? next.toFixed(editDecimals) : String(next);

  const startEdit = () => {
    if (disabled) return;
    setDraft(formatEditValue(value));
    setEditing(true);
  };

  const cancelEdit = () => {
    setDraft(formatEditValue(value));
    setEditing(false);
  };

  const commitEdit = () => {
    setEditing(false);
    const parsed = Number(draft.trim());
    const next = clampRangeValue(parsed, min, max, step);
    if (next !== value) onChange(next);
  };

  const valueBoxClass =
    "min-w-[52px] shrink-0 text-right font-mono tracking-mono text-small leading-5 text-[var(--text-primary)]";

  return (
    <Tooltip label={disabled ? disabledHint : undefined}>
      <Field label={label} description={hint} className={disabled ? "opacity-45" : undefined}>
        {(control) => (
          <div className="flex items-center gap-3">
            <input
              {...control}
              type="range"
              min={min}
              max={max}
              step={step}
              value={value}
              disabled={disabled}
              onChange={(e) => onChange(Number(e.target.value))}
              className="h-1.5 min-w-0 flex-1 cursor-pointer accent-[var(--accent-orange)] disabled:cursor-not-allowed"
            />
            {editing ? (
              <div className={`flex items-center justify-end gap-0.5 ${valueBoxClass}`}>
                {editPrefix ? (
                  <span className="font-mono tracking-mono text-small leading-5 text-[var(--text-primary)]" aria-hidden>
                    {editPrefix}
                  </span>
                ) : null}
                <input
                  ref={inputRef}
                  type="text"
                  inputMode={editDecimals !== undefined ? "decimal" : "numeric"}
                  value={draft}
                  aria-label={t("rag.valueOf", "{{label}} value", { label })}
                  className="w-[3.25rem] rounded-[6px] border border-solid border-[var(--accent-orange)] bg-[var(--bg-primary)] px-1 py-0.5 text-right font-mono tracking-mono text-small leading-5 text-[var(--text-primary)] focus:outline-none"
                  onChange={(e) => setDraft(e.target.value)}
                  onBlur={commitEdit}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !isImeComposing(e)) {
                      e.preventDefault();
                      commitEdit();
                    }
                    if (e.key === "Escape") {
                      e.preventDefault();
                      cancelEdit();
                    }
                  }}
                />
              </div>
            ) : (
              <Tooltip label={disabled ? undefined : t("rag.editValue", "Edit {{label}}", { label })}>
                <button
                  type="button"
                  disabled={disabled}
                  aria-label={t("rag.editValue", "Edit {{label}}", { label })}
                  className={`${valueBoxClass} cursor-text rounded-[6px] px-1 py-0.5 transition-colors duration-fast ease-out hover:bg-[var(--bg-tertiary)] focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)] disabled:cursor-not-allowed`}
                  onClick={startEdit}
                >
                  {display}
                </button>
              </Tooltip>
            )}
          </div>
        )}
      </Field>
    </Tooltip>
  );
}

function SectionCard({
  icon: Icon,
  title,
  children,
}: {
  icon: typeof SlidersHorizontal;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className="rounded-[12px] border border-solid border-[var(--border-subtle)] bg-[var(--bg-primary)] p-4">
      <h4 className="mb-3 flex items-center gap-2 text-small font-semibold text-[var(--text-primary)]">
        <Icon className="size-4 shrink-0 text-[var(--text-secondary)]" strokeWidth={2} aria-hidden />
        {title}
      </h4>
      <div className="flex flex-col gap-4">{children}</div>
    </section>
  );
}

export function DataroomRagSettings({
  config,
  embeddingModels,
  onSave,
  saving = false,
}: RagSettingsProps) {
  const { t } = useTranslation("common");
  const [draft, setDraft] = useState(config);
  const savedDraft = useMemo(
    () => ({
      ...config,
      settings: normalizeRagEmbeddingSettings(config.settings, embeddingModels, config.settings),
    }),
    [config, embeddingModels],
  );
  const settings = draft.settings;
  const dirty = !ragConfigsEqual(draft, savedDraft);
  const useCatalog = embeddingModels.length > 0;

  const embeddingProviders = useMemo(() => {
    if (useCatalog) {
      return [...new Set(embeddingModels.map((m) => m.provider))].sort((a, b) =>
        a.localeCompare(b),
      );
    }
    return RAG_EMBEDDING_PROVIDERS.map((p) => p.id);
  }, [embeddingModels, useCatalog]);

  const selectedEmbeddingProvider = useMemo(() => {
    if (useCatalog) {
      const match = findEmbeddingCatalogModel(settings.embedding_model, embeddingModels);
      return match?.provider ?? embeddingModels[0]?.provider ?? "";
    }
    return settings.embedding_provider;
  }, [useCatalog, embeddingModels, settings.embedding_model, settings.embedding_provider]);

  const modelsForEmbeddingProvider = useMemo(() => {
    if (useCatalog) {
      const pool = embeddingModels.filter((m) => m.provider === selectedEmbeddingProvider);
      const models = pool.length > 0 ? pool : embeddingModels;
      if (!models.some((m) => m.id === settings.embedding_model)) {
        return [
          {
            id: settings.embedding_model,
            label: settings.embedding_model,
            provider: selectedEmbeddingProvider,
          },
          ...models,
        ];
      }
      return models;
    }
    const provider = RAG_EMBEDDING_PROVIDERS.find((p) => p.id === settings.embedding_provider);
    return (provider?.models ?? [settings.embedding_model]).map((id) => ({
      id,
      label: id,
      provider: provider?.label ?? settings.embedding_provider,
    }));
  }, [
    useCatalog,
    embeddingModels,
    selectedEmbeddingProvider,
    settings.embedding_provider,
    settings.embedding_model,
  ]);

  useEffect(() => {
    setDraft(savedDraft);
  }, [savedDraft]);

  const editField = <K extends keyof RagSettings>(key: K, value: RagSettings[K]) => {
    setDraft({ settings: { ...settings, [key]: value } });
  };

  const handleSave = async () => {
    const saved = await onSave(draft);
    if (!saved) return;
    setDraft({
      settings: normalizeRagEmbeddingSettings(saved.settings, embeddingModels, saved.settings),
    });
  };
  const usesTokenChunking = settings.chunking_method === "token";

  return (
    <div className="flex flex-col gap-3">
      {/* Chunking & embeddings */}
      <SectionCard icon={SlidersHorizontal} title={t("rag.chunkingEmbeddings", "Chunking & embeddings")}>
        <Field
          label={t("rag.chunkingMethod", "Chunking method")}
          description={t("rag.chunkingMethodDesc", "Fixed windows by token count, or meaning-based splits for semantic.")}
        >
          {(control) => (
            <Select
              value={settings.chunking_method}
              onValueChange={(next) => editField("chunking_method", next as RagSettings["chunking_method"])}
            >
              <SelectTrigger {...control}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="token">{t("rag.tokenBased", "Token-based")}</SelectItem>
                <SelectItem value="semantic">{t("dataroom.semantic", "Semantic")}</SelectItem>
              </SelectContent>
            </Select>
          )}
        </Field>

        <RangeField
          label={t("rag.targetTokens", "Target tokens")}
          hint={t("rag.targetTokensHint", "Maximum size of a chunk before it is split.")}
          min={128}
          max={2048}
          step={1}
          value={settings.target_tokens}
          display={String(settings.target_tokens)}
          disabled={!usesTokenChunking}
          disabledHint={t("rag.onlyTokenChunking", "Only used for token-based chunking.")}
          onChange={(v) => editField("target_tokens", v)}
        />

        <RangeField
          label={t("rag.overlapTokens", "Overlap tokens")}
          hint={t("rag.overlapTokensHint", "Tokens shared between neighboring chunks to preserve context.")}
          min={0}
          max={256}
          step={1}
          value={settings.overlap_tokens}
          display={String(settings.overlap_tokens)}
          disabled={!usesTokenChunking}
          disabledHint={t("rag.onlyTokenChunking", "Only used for token-based chunking.")}
          onChange={(v) => editField("overlap_tokens", v)}
        />

        <Field label={t("rag.embeddingProvider", "Embedding provider")}>
          {(control) => (
            <Select
              value={selectedEmbeddingProvider}
              onValueChange={(nextProvider) => {
                if (useCatalog) {
                  const first = embeddingModels.find((m) => m.provider === nextProvider);
                  if (!first) return;
                  setDraft({
                    settings: { ...settings, embedding_provider: first.provider, embedding_model: first.id },
                  });
                  return;
                }
                const fallback = RAG_EMBEDDING_PROVIDERS.find((p) => p.id === nextProvider);
                if (!fallback) return;
                setDraft({
                  settings: { ...settings, embedding_provider: fallback.id, embedding_model: fallback.models[0] },
                });
              }}
            >
              <SelectTrigger {...control}>
                {/* A provider missing from the list would otherwise leave the trigger blank. */}
                <SelectValue placeholder={t("rag.chooseProvider", "Choose a provider")} />
              </SelectTrigger>
              <SelectContent>
                {useCatalog
                  ? embeddingProviders.filter(Boolean).map((provider) => (
                      <SelectItem key={provider} value={provider}>
                        {provider}
                      </SelectItem>
                    ))
                  : RAG_EMBEDDING_PROVIDERS.map((p) => (
                      <SelectItem key={p.id} value={p.id}>
                        {p.label}
                      </SelectItem>
                    ))}
              </SelectContent>
            </Select>
          )}
        </Field>

        <Field label={t("rag.embeddingModel", "Embedding model")}>
          {(control) => (
            <Select
              value={settings.embedding_model}
              onValueChange={(modelId) => {
                const entry = findEmbeddingCatalogModel(modelId, embeddingModels);
                if (useCatalog && entry) {
                  setDraft({
                    settings: { ...settings, embedding_provider: entry.provider, embedding_model: entry.id },
                  });
                  return;
                }
                editField("embedding_model", modelId);
              }}
            >
              <SelectTrigger {...control}>
                <SelectValue placeholder={t("rag.chooseModel", "Choose a model")} />
              </SelectTrigger>
              <SelectContent>
                {/* Radix reserves the empty value for "nothing selected", so an unset model is not a row. */}
                {modelsForEmbeddingProvider.filter((m) => m.id).map((m) => (
                  <SelectItem key={m.id} value={m.id}>
                    {useCatalog ? m.label : m.id}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        </Field>
      </SectionCard>

      <div className="flex items-center gap-2 border-t border-solid border-[var(--border-subtle)] pt-3">
        <div className="min-w-0 flex-1">
          {dirty ? (
            <p className="text-small leading-4 text-[var(--text-muted)]">{t("dataroom.unsavedChanges", "Unsaved changes")}</p>
          ) : null}
        </div>
        <Button
          variant={dirty ? "primary" : "outline"}
          size="sm"
          leftIcon={<Save className="size-4" strokeWidth={2} aria-hidden />}
          className="shrink-0"
          disabled={!dirty || saving}
          onClick={() => void handleSave()}
        >
          {saving ? t("common.saving", "Saving…") : t("common.save", "Save")}
        </Button>
      </div>
    </div>
  );
}
