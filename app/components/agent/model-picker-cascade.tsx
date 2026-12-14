import { useId, useMemo, useState, type CSSProperties } from "react";
import { useTranslation } from "react-i18next";
import * as Lucide from "lucide-react";
import type { LiteLLMModelOption } from "~/lib/agents.server";
import {
  Menu,
  MenuContent,
  MenuRadioGroup,
  MenuRadioItem,
  MenuScroll,
  MenuSub,
  MenuSubContent,
  MenuSubTrigger,
  MenuTrigger,
} from "~/components/ui/molecules/menu";
import { Tooltip } from "~/components/ui/molecules/tooltip";

/**
 * One model the picker can offer.
 *
 * A named type of its own rather than a plain alias: a plain alias keeps the
 * source type's name, and this one is what the props table prints.
 */
type ModelOption = Pick<LiteLLMModelOption, keyof LiteLLMModelOption>;

const PROVIDER_LOGO_PATHS: Record<string, string> = {
  openai:
    "M22.282 9.821a6 6 0 0 0-.516-4.91a6.05 6.05 0 0 0-6.51-2.9A6.065 6.065 0 0 0 4.981 4.18a6 6 0 0 0-3.998 2.9a6.05 6.05 0 0 0 .743 7.097a5.98 5.98 0 0 0 .51 4.911a6.05 6.05 0 0 0 6.515 2.9A6 6 0 0 0 13.26 24a6.06 6.06 0 0 0 5.772-4.206a6 6 0 0 0 3.997-2.9a6.06 6.06 0 0 0-.747-7.073M13.26 22.43a4.48 4.48 0 0 1-2.876-1.04l.141-.081l4.779-2.758a.8.8 0 0 0 .392-.681v-6.737l2.02 1.168a.07.07 0 0 1 .038.052v5.583a4.504 4.504 0 0 1-4.494 4.494M3.6 18.304a4.47 4.47 0 0 1-.535-3.014l.142.085l4.783 2.759a.77.77 0 0 0 .78 0l5.843-3.369v2.332a.08.08 0 0 1-.033.062L9.74 19.95a4.5 4.5 0 0 1-6.14-1.646M2.34 7.896a4.5 4.5 0 0 1 2.366-1.973V11.6a.77.77 0 0 0 .388.677l5.815 3.354l-2.02 1.168a.08.08 0 0 1-.071 0l-4.83-2.786A4.504 4.504 0 0 1 2.34 7.872zm16.597 3.855l-5.833-3.387L15.119 7.2a.08.08 0 0 1 .071 0l4.83 2.791a4.494 4.494 0 0 1-.676 8.105v-5.678a.79.79 0 0 0-.407-.667m2.01-3.023l-.141-.085l-4.774-2.782a.78.78 0 0 0-.785 0L9.409 9.23V6.897a.07.07 0 0 1 .028-.061l4.83-2.787a4.5 4.5 0 0 1 6.68 4.66zm-12.64 4.135l-2.02-1.164a.08.08 0 0 1-.038-.057V6.075a4.5 4.5 0 0 1 7.375-3.453l-.142.08L8.704 5.46a.8.8 0 0 0-.393.681zm1.097-2.365l2.602-1.5l2.607 1.5v2.999l-2.597 1.5l-2.607-1.5Z",
  claude:
    "m4.714 15.956l4.718-2.648l.079-.23l-.08-.128h-.23l-.79-.048l-2.695-.073l-2.337-.097l-2.265-.122l-.57-.121l-.535-.704l.055-.353l.48-.321l.685.06l1.518.104l2.277.157l1.651.098l2.447.255h.389l.054-.158l-.133-.097l-.103-.098l-2.356-1.596l-2.55-1.688l-1.336-.972l-.722-.491L2 6.223l-.158-1.008l.656-.722l.88.06l.224.061l.893.686l1.906 1.476l2.49 1.833l.364.304l.146-.104l.018-.072l-.164-.274l-1.354-2.446l-1.445-2.49l-.644-1.032l-.17-.619a3 3 0 0 1-.103-.729L6.287.133L6.7 0l.995.134l.42.364l.619 1.415L9.735 4.14l1.555 3.03l.455.898l.243.832l.09.255h.159V9.01l.127-1.706l.237-2.095l.23-2.695l.08-.76l.376-.91l.747-.492l.583.28l.48.685l-.067.444l-.286 1.851l-.558 2.903l-.365 1.942h.213l.243-.242l.983-1.306l1.652-2.064l.728-.82l.85-.904l.547-.431h1.032l.759 1.129l-.34 1.166l-1.063 1.347l-.88 1.142l-1.263 1.7l-.79 1.36l.074.11l.188-.02l2.853-.606l1.542-.28l1.84-.315l.832.388l.09.395l-.327.807l-1.967.486l-2.307.462l-3.436.813l-.043.03l.049.061l1.548.146l.662.036h1.62l3.018.225l.79.522l.473.638l-.08.485l-1.213.62l-1.64-.389l-3.825-.91l-1.31-.329h-.183v.11l1.093 1.068l2.003 1.81l2.508 2.33l.127.578l-.321.455l-.34-.049l-2.204-1.657l-.85-.747l-1.925-1.62h-.127v.17l.443.649l2.343 3.521l.122 1.08l-.17.353l-.607.213l-.668-.122l-1.372-1.924l-1.415-2.168l-1.141-1.943l-.14.08l-.674 7.254l-.316.37l-.728.28l-.607-.461l-.322-.747l.322-1.476l.388-1.924l.316-1.53l.285-1.9l.17-.632l-.012-.042l-.14.018l-1.432 1.967l-2.18 2.945l-1.724 1.845l-.413.164l-.716-.37l.066-.662l.401-.589l2.386-3.036l1.439-1.882l.929-1.086l-.006-.158h-.055L4.138 18.56l-1.13.146l-.485-.456l.06-.746l.231-.243l1.907-1.312Z",
  qwen:
    "M23.919 14.545L20.817 9.17l1.47-2.544a.56.56 0 0 0 0-.566l-1.633-2.83a.57.57 0 0 0-.49-.283h-6.207L12.487.402a.57.57 0 0 0-.49-.284H8.732a.56.56 0 0 0-.49.284L5.139 5.775h-2.94a.56.56 0 0 0-.49.284L.077 8.887a.56.56 0 0 0 0 .567L3.18 14.83l-1.47 2.545a.56.56 0 0 0 0 .566l1.634 2.83a.57.57 0 0 0 .49.283h6.205l1.47 2.545a.57.57 0 0 0 .49.284h3.266a.57.57 0 0 0 .49-.284l3.104-5.375h2.94a.57.57 0 0 0 .49-.283l1.634-2.828a.55.55 0 0 0-.004-.568M8.733.686l1.634 2.828l-1.634 2.828H21.8L20.164 9.17H7.425L5.63 6.06Zm1.306 19.801l-6.205-.002l1.634-2.83h3.265L2.201 6.344h3.267q3.182 5.517 6.367 11.032zm10.124-5.66L18.53 12l-6.532 11.315l-1.634-2.83c2.129-3.673 4.25-7.351 6.373-11.028h3.592l3.102 5.374z",
  anthropic:
    "M17.3041 3.541h-3.6718l6.696 16.918H24Zm-10.6082 0L0 20.459h3.7442l1.3693-3.5527h7.0052l1.3693 3.5528h3.7442L10.5363 3.5409Zm-.3712 10.2232 2.2914-5.9456 2.2914 5.9456Z",
  google:
    "M11.04 19.32Q12 21.51 12 24q0-2.49.93-4.68.96-2.19 2.58-3.81t3.81-2.55Q21.51 12 24 12q-2.49 0-4.68-.93a12.3 12.3 0 0 1-3.81-2.58 12.3 12.3 0 0 1-2.58-3.81Q12 2.49 12 0q0 2.49-.96 4.68-.93 2.19-2.55 3.81a12.3 12.3 0 0 1-3.81 2.58Q2.49 12 0 12q2.49 0 4.68.96 2.19.93 3.81 2.55t2.55 3.81",
  mistral:
    "M17.143 3.429v3.428h-3.429v3.429h-3.428V6.857H6.857V3.43H3.43v13.714H0v3.428h10.286v-3.428H6.857v-3.429h3.429v3.429h3.429v-3.429h3.428v3.429h-3.428v3.428H24v-3.428h-3.43V3.429z",
  deepseek:
    "M23.748 4.651c-.254-.124-.364.113-.512.233-.051.04-.094.09-.137.137-.372.397-.806.657-1.373.626-.829-.046-1.537.214-2.163.848-.133-.782-.575-1.248-1.247-1.548-.352-.155-.708-.311-.955-.65-.172-.24-.219-.509-.305-.774-.055-.16-.11-.323-.293-.35-.2-.031-.278.136-.356.276-.313.572-.434 1.202-.422 1.84.027 1.436.633 2.58 1.838 3.393.137.094.172.187.129.323-.082.28-.18.553-.266.833-.055.179-.137.218-.328.14a5.5 5.5 0 0 1-1.737-1.179c-.857-.828-1.631-1.743-2.597-2.46a12 12 0 0 0-.689-.47c-.985-.957.13-1.743.387-1.836.27-.098.094-.433-.778-.428-.872.003-1.67.295-2.687.685a3 3 0 0 1-.465.136 9.6 9.6 0 0 0-2.883-.101c-1.885.21-3.39 1.1-4.497 2.622C.082 8.776-.231 10.854.152 13.02c.403 2.284 1.568 4.175 3.36 5.653 1.857 1.533 3.997 2.284 6.438 2.14 1.482-.085 3.132-.284 4.994-1.86.47.234.962.328 1.78.398.629.058 1.235-.031 1.705-.129.735-.155.684-.836.418-.961-2.155-1.004-1.682-.595-2.112-.926 1.095-1.295 2.768-3.598 3.284-6.733.05-.346.115-.834.108-1.114-.004-.171.035-.238.23-.257a4.2 4.2 0 0 0 1.545-.475c1.397-.763 1.96-2.016 2.093-3.517.02-.23-.004-.467-.247-.588M11.58 18.168c-2.088-1.642-3.101-2.183-3.52-2.16-.39.024-.32.472-.234.763.09.288.207.487.371.74.114.167.192.416-.113.603-.673.416-1.842-.14-1.897-.168-1.361-.801-2.5-1.86-3.301-3.306-.775-1.393-1.225-2.888-1.299-4.482-.02-.385.094-.522.477-.592a4.7 4.7 0 0 1 1.53-.038c2.131.311 3.946 1.264 5.467 2.774.868.86 1.525 1.887 2.202 2.89.72 1.066 1.494 2.082 2.48 2.915.348.291.626.513.892.677-.802.09-2.14.109-3.055-.615zm1.001-6.44a.306.306 0 0 1 .415-.287.3.3 0 0 1 .113.074.3.3 0 0 1 .086.214c0 .17-.136.307-.308.307a.303.303 0 0 1-.306-.307m3.11 1.596c-.2.081-.4.151-.591.16a1.25 1.25 0 0 1-.798-.254c-.274-.23-.47-.358-.551-.758a1.7 1.7 0 0 1 .015-.588c.07-.327-.007-.537-.238-.727-.188-.156-.426-.199-.689-.199a.6.6 0 0 1-.254-.078.253.253 0 0 1-.114-.358 1 1 0 0 1 .192-.21c.356-.202.767-.136 1.146.016.352.144.618.408 1.001.782.392.451.462.576.685.915.176.264.336.536.446.848.066.194-.02.353-.25.45",
  perplexity:
    "M22.3977 7.0896h-2.3106V.0676l-7.5094 6.3542V.1577h-1.1554v6.1966L4.4904 0v7.0896H1.6023v10.3976h2.8882V24l6.932-6.3591v6.2005h1.1554v-6.0469l6.9318 6.1807v-6.4879h2.8882V7.0896zm-3.4657-4.531v4.531h-5.355l5.355-4.531zm-13.2862.0676 4.8691 4.4634H5.6458V2.6262zM2.7576 16.332V8.245h7.8476l-6.1149 6.1147v1.9723H2.7576zm2.8882 5.0404v-3.8852h.0001v-2.6488l5.7763-5.7764v7.0111l-5.7764 5.2993zm12.7086.0248-5.7766-5.1509V9.0618l5.7766 5.7766v6.5588zm2.8882-5.0652h-1.733v-1.9723L13.3948 8.245h7.8478v8.087z",
  xai:
    "M14.234 10.162 22.977 0h-2.072l-7.591 8.824L7.251 0H.258l9.168 13.343L.258 24H2.33l8.016-9.318L16.749 24h6.993zm-2.837 3.299-.929-1.329L3.076 1.56h3.182l5.965 8.532.929 1.329 7.754 11.09h-3.182z",
  meta:
    "M6.915 4.03c-1.968 0-3.683 1.28-4.871 3.113C.704 9.208 0 11.883 0 14.449c0 .706.07 1.369.21 1.973a6.624 6.624 0 0 0 .265.86 5.297 5.297 0 0 0 .371.761c.696 1.159 1.818 1.927 3.593 1.927 1.497 0 2.633-.671 3.965-2.444.76-1.012 1.144-1.626 2.663-4.32l.756-1.339.186-.325c.061.1.121.196.183.3l2.152 3.595c.724 1.21 1.665 2.556 2.47 3.314 1.046.987 1.992 1.22 3.06 1.22 1.075 0 1.876-.355 2.455-.843a3.743 3.743 0 0 0 .81-.973c.542-.939.861-2.127.861-3.745 0-2.72-.681-5.357-2.084-7.45-1.282-1.912-2.957-2.93-4.716-2.93-1.047 0-2.088.467-3.053 1.308-.652.57-1.257 1.29-1.82 2.05-.69-.875-1.335-1.547-1.958-2.056-1.182-.966-2.315-1.303-3.454-1.303zm10.16 2.053c1.147 0 2.188.758 2.992 1.999 1.132 1.748 1.647 4.195 1.647 6.4 0 1.548-.368 2.9-1.839 2.9-.58 0-1.027-.23-1.664-1.004-.496-.601-1.343-1.878-2.832-4.358l-.617-1.028a44.908 44.908 0 0 0-1.255-1.98c.07-.109.141-.224.211-.327 1.12-1.667 2.118-2.602 3.358-2.602zm-10.201.553c1.265 0 2.058.791 2.675 1.446.307.327.737.871 1.234 1.579l-1.02 1.566c-.757 1.163-1.882 3.017-2.837 4.338-1.191 1.649-1.81 1.817-2.486 1.817-.524 0-1.038-.237-1.383-.794-.263-.426-.464-1.13-.464-2.046 0-2.221.63-4.535 1.66-6.088.454-.687.964-1.226 1.533-1.533a2.264 2.264 0 0 1 1.088-.285z",
};

// Marks that fill their whole 24-unit box read larger than an outline icon of the same size, so
// they draw a little smaller to sit level with the menu's other icons.
const FULL_BLEED_LOGOS = new Set(["claude", "google", "openai", "qwen", "perplexity", "xai"]);

// Each lab's own mark colour, for surfaces that show the logo as identity rather than as a menu
// icon. Marks whose brand colour is black or white (OpenAI, Anthropic, xAI) keep the text colour.
const BRAND_LOGO_FILLS: Record<string, string> = {
  claude: "#D97757",
  mistral: "#FA520F",
  deepseek: "#4D6BFE",
  meta: "#0081FB",
  qwen: "#615CED",
  perplexity: "#20808D",
};

export function ProviderLogo({
  provider,
  className = "size-4",
  brand = false,
}: {
  provider: string;
  className?: string;
  /** Draw the mark in the lab's own colours instead of the text colour. */
  brand?: boolean;
}) {
  const gradientId = useId();
  const p = provider.toLowerCase();
  const path = PROVIDER_LOGO_PATHS[p];
  if (path) {
    // Gemini's spark is a gradient, not a flat colour.
    const gemini = brand && p === "google";
    return (
      <svg
        viewBox="0 0 24 24"
        fill={gemini ? `url(#${gradientId})` : brand ? (BRAND_LOGO_FILLS[p] ?? "currentColor") : "currentColor"}
        className={className}
        style={FULL_BLEED_LOGOS.has(p) ? ({ "--icon-optical": 0.88 } as CSSProperties) : undefined}
        aria-hidden
      >
        {gemini ? (
          <defs>
            <linearGradient id={gradientId} x1="0" y1="24" x2="24" y2="0" gradientUnits="userSpaceOnUse">
              <stop offset="0" stopColor="#4796E3" />
              <stop offset="0.55" stopColor="#9177C7" />
              <stop offset="1" stopColor="#CA6673" />
            </linearGradient>
          </defs>
        ) : null}
        <path d={path} />
      </svg>
    );
  }
  return (
    <span
      className={`inline-flex items-center justify-center rounded-[4px] bg-[var(--bg-tertiary)] text-[9px] font-bold uppercase leading-none text-[var(--text-secondary)] ${className}`}
      aria-hidden
    >
      {provider.slice(0, 2)}
    </span>
  );
}

// Model id prefix -> the family's own mark. Hosts (OpenRouter, Bedrock, Ollama) serve other
// labs' models, so the provider's logo alone would say the wrong thing.
const MODEL_FAMILY_LOGOS: [RegExp, string][] = [
  [/^claude/, "claude"],
  [/^(gemini|gemma)/, "google"],
  [/^(gpt|chatgpt|o\d|codex)/, "openai"],
  [/^(mistral|mixtral|codestral|ministral|magistral|devstral|pixtral)/, "mistral"],
  [/^deepseek/, "deepseek"],
  [/^llama/, "meta"],
  [/^grok/, "xai"],
  [/^(qwen|qwq)/, "qwen"],
  [/^sonar/, "perplexity"],
];

export function ModelLogo({
  model,
  className,
  brand,
}: {
  model: Pick<ModelOption, "id" | "provider">;
  className?: string;
  brand?: boolean;
}) {
  const id = (model.id.split("/").pop() ?? model.id).toLowerCase();
  const family = MODEL_FAMILY_LOGOS.find(([re]) => re.test(id))?.[1];
  return <ProviderLogo provider={family ?? model.provider} className={className} brand={brand} />;
}

const fieldInputClass =
  "min-w-0 w-full rounded-[6px] border border-solid border-[var(--border-subtle)] bg-[var(--bg-primary)] px-2 py-1.5 text-left font-[family-name:var(--font-body)] text-body text-[var(--text-primary)] placeholder:text-[var(--text-disabled)] hover:border-[var(--border-default)] focus:border-[var(--border-default)] focus:outline-none";

export function ModelPickerCascade({
  models,
  selectedModelId,
  onSelect,
  disabled,
}: {
  models: ModelOption[];
  selectedModelId: string;
  onSelect: (id: string, provider: string) => void;
  disabled?: boolean;
}) {
  const { t } = useTranslation("common");
  const [open, setOpen] = useState(false);

  const providers = useMemo(
    () => [...new Set(models.map((m) => m.provider))].sort((a, b) => a.localeCompare(b)),
    [models],
  );

  const modelsByProvider = useMemo(() => {
    const map = new Map<string, LiteLLMModelOption[]>();
    for (const m of models) {
      const list = map.get(m.provider) ?? [];
      list.push(m);
      map.set(m.provider, list);
    }
    return map;
  }, [models]);

  const selectedModel = models.find((m) => m.id === selectedModelId);
  // A saved model absent from the catalog can no longer be routed: the agent will fail at
  // send time, so say so here rather than rendering a bare id that looks fine.
  const unsupported = Boolean(selectedModelId) && models.length > 0 && !selectedModel;
  const displayLabel = selectedModel ? `${selectedModel.provider} / ${selectedModel.label}` : String(selectedModelId);
  const unsupportedHint = t(
    "agent.modelUnavailable",
    "This model is no longer available. Pick another one.",
  );

  function pick(id: string, provider: string) {
    onSelect(id, provider);
    setOpen(false);
  }

  return (
    <div className="min-w-0 flex-1">
      <Menu open={open} onOpenChange={setOpen}>
        <Tooltip label={unsupported ? unsupportedHint : undefined}>
          <MenuTrigger asChild>
            <button
              type="button"
              disabled={disabled}
              className={`${fieldInputClass} flex items-center gap-2 ${disabled ? "cursor-not-allowed" : "cursor-pointer"} ${unsupported ? "border-[var(--accent-red)]" : ""}`}
              aria-label={t("agent.selectModel", "Select model")}
            >
              {selectedModel ? <ModelLogo model={selectedModel} className="size-4 shrink-0" /> : null}
              {unsupported ? (
                <Lucide.AlertTriangle className="size-4 shrink-0 text-[var(--accent-red)]" strokeWidth={2} aria-hidden />
              ) : null}
              <span className="min-w-0 flex-1 truncate text-left">{displayLabel}</span>
              <Lucide.ChevronDown className="size-3.5 shrink-0 text-[var(--text-secondary)]" strokeWidth={2} aria-hidden />
            </button>
          </MenuTrigger>
        </Tooltip>
        <MenuContent align="start" className="w-[240px]">
          {providers.map((p) => (
            <MenuSub key={p}>
              <MenuSubTrigger
                icon={<ProviderLogo provider={p} />}
                hint={selectedModel?.provider === p ? selectedModel.label : undefined}
              >
                {p}
              </MenuSubTrigger>
              <MenuSubContent className="w-[220px]">
                <MenuScroll>
                  <MenuRadioGroup value={selectedModelId} onValueChange={(id) => pick(id, p)}>
                    {(modelsByProvider.get(p) ?? []).map((m) => (
                      <MenuRadioItem key={m.id} value={m.id} icon={<ModelLogo model={m} />}>
                        {m.label}
                      </MenuRadioItem>
                    ))}
                  </MenuRadioGroup>
                </MenuScroll>
              </MenuSubContent>
            </MenuSub>
          ))}
        </MenuContent>
      </Menu>
    </div>
  );
}
