/**
 * Miniature screenshots for the Home header cards: each setup step, and each
 * build card after setup, shows the screen it leads to, so a user recognises
 * the composer, the Dataroom, the Agent Library and the canvas when they get there.
 *
 * Rendered, not captured. The agent deck is the real `AgentCard` over sample
 * data. The Dataroom cards are shortened copies of `FolderCard` and `FileCard`
 * (same chrome, less height) so a whole deck fits the window, and the composer
 * and canvas are drawn from the classes of components too stateful to mount
 * here. Every stage is laid out at real size and scaled into the card's
 * 202 x 112 window, which keeps the pictures on the current theme. Sample
 * copy resolves at render, so the pictures speak the viewer's language too.
 *
 * Lazy-loaded by home-header, and decorative only: the header's window is
 * `inert` and `aria-hidden`.
 */
import {
  ArrowUp,
  ChevronDown,
  FileSpreadsheet,
  FileText,
  Folder,
  MoreVertical,
  Plus,
  type LucideIcon,
} from "lucide-react";
import type { CSSProperties, ReactNode } from "react";

import { AgentCard } from "~/components/agent/agent-card";
import { AgentGlyph } from "~/components/chat/agent-glyph";
import { PREVIEW_H, PREVIEW_W, type OnboardingStepKey } from "~/components/home/home-core";
import { NODE_TYPE_ICONS } from "~/components/workflow/step-io";
import { edgePath } from "~/components/workflow/workflow-graph-thumbnail";
import { tr } from "~/lib/tr";
import { cn } from "~/utils/cn";

/** A real-size stage, scaled down so its width fills the window. */
function Stage({
  scale,
  children,
  className,
}: {
  scale: number;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn("absolute left-0 top-0 origin-top-left", className)}
      style={{ width: PREVIEW_W / scale, height: PREVIEW_H / scale, transform: `scale(${scale})` }}
    >
      {children}
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Chat: the composer
// ─────────────────────────────────────────────────────────────────────────────

/** `ChatComposer` at rest: its card, an empty prompt, and the control row. */
function ComposerPreview() {
  return (
    <Stage scale={0.56} className="flex items-center px-6">
      <div className="w-full rounded-[20px] border border-solid border-[var(--border-subtle)] bg-[var(--bg-primary)] p-[20px] shadow-elevation-1">
        <div className="flex min-h-[36px] items-start py-[4px]">
          <span className="text-paragraph font-medium leading-[1.5] text-[var(--text-muted)]">
            {tr("home.preview.askAnything", "Ask anything")}
          </span>
        </div>
        <div className="mt-[8px] flex items-center gap-[4px]">
          <span className="flex size-[32px] items-center justify-center rounded-[10px] text-[var(--text-secondary)]">
            <Plus className="size-[18px]" strokeWidth={2} />
          </span>
          <span className="mx-[4px] h-[16px] w-px bg-[var(--border-subtle)]" />
          <span className="flex h-[32px] items-center gap-[6px] rounded-[10px] px-[8px] text-small text-[var(--text-secondary)]">
            <AgentGlyph iconName="Truck" color="#0284c7" size="sm" />
            <span className="font-medium">Freight Ops</span>
            <ChevronDown className="size-[14px] text-[var(--text-muted)]" strokeWidth={2} />
          </span>
          <span className="flex-1" />
          <span className="flex size-[32px] items-center justify-center rounded-[10px] bg-[var(--bg-elevated)] text-[var(--text-primary)]">
            <ArrowUp className="size-5" strokeWidth={2} />
          </span>
        </div>
      </div>
    </Stage>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Decks: three cards fanned from one point, centred in the window
// ─────────────────────────────────────────────────────────────────────────────

const DECK_SCALE = 0.44;
const DECK_CARD_W = 200;

/** Back-left, back-right, then the front card, which paints last. */
const FAN: string[] = [
  "translateX(-112px) translateY(10px) rotate(-7deg)",
  "translateX(112px) translateY(10px) rotate(7deg)",
  "",
];

function Deck({ children }: { children: [ReactNode, ReactNode, ReactNode] }) {
  return (
    <Stage scale={DECK_SCALE}>
      {children.map((card, i) => (
        <div
          key={i}
          className="absolute left-1/2 top-1/2 rounded-[12px] shadow-elevation-1"
          style={
            {
              width: DECK_CARD_W,
              marginLeft: -DECK_CARD_W / 2,
              // Centred on its own height first, so cards of any height share the middle.
              transform: `translateY(-50%) ${FAN[i]}`,
            } as CSSProperties
          }
        >
          {card}
        </div>
      ))}
    </Stage>
  );
}

/** Grey lines standing in for a page of text. */
function TextLines({ widths }: { widths: number[] }) {
  return (
    <div className="flex flex-col gap-[5px]">
      {widths.map((w, i) => (
        <span
          key={i}
          className="h-[4px] rounded-full bg-[var(--border-default)]"
          style={{ width: `${w}%` }}
        />
      ))}
    </div>
  );
}

/** A sheet's cells, header row shaded. */
function SheetGrid({ rows }: { rows: number }) {
  return (
    <div className="grid grid-cols-3 gap-px overflow-hidden rounded-[3px] bg-[var(--border-subtle)]">
      {Array.from({ length: rows * 3 }, (_, i) => (
        <span
          key={i}
          className={cn("h-[9px]", i < 3 ? "bg-[var(--bg-tertiary)]" : "bg-[var(--bg-primary)]")}
        />
      ))}
    </div>
  );
}

type SampleFile = { name: string; kind: "doc" | "sheet"; lines: number[] };

function sampleFiles(): SampleFile[] {
  return [
    { name: tr("home.preview.file.sop", "Carrier SOP.docx"), kind: "doc", lines: [55, 90, 80, 95, 40] },
    { name: tr("home.preview.file.rates", "Lane rates.xlsx"), kind: "sheet", lines: [] },
    { name: tr("home.preview.file.fuel", "Fuel surcharge.md"), kind: "doc", lines: [70, 85, 60] },
    { name: tr("home.preview.file.booking", "Booking notice.md"), kind: "doc", lines: [45, 90, 75] },
  ];
}

/** `FileKindBadge`'s glyph and tint for the two kinds the deck shows. */
const KIND_BADGE: Record<SampleFile["kind"], { icon: LucideIcon; tint: string }> = {
  doc: { icon: FileText, tint: "text-[var(--accent-blue)] bg-[var(--accent-blue-tint)]" },
  sheet: {
    icon: FileSpreadsheet,
    tint: "text-[var(--accent-green)] bg-[var(--accent-green-tint)]",
  },
};

function FileBody({ file, rows }: { file: SampleFile; rows: number }) {
  return file.kind === "sheet" ? <SheetGrid rows={rows} /> : <TextLines widths={file.lines} />;
}

/** The name row both Dataroom cards end on: badge, name, one quiet line, kebab. */
function ResourceFooter({ badge, name, meta }: { badge: ReactNode; name: string; meta: string }) {
  return (
    <div className="flex items-center gap-2 px-3 pb-3 pt-2">
      {badge}
      <div className="min-w-0 flex-1">
        <p className="truncate text-body font-semibold leading-5 text-[var(--text-primary)]">{name}</p>
        <p className="truncate text-small leading-4 text-[var(--text-secondary)]">{meta}</p>
      </div>
      <MoreVertical className="size-4 shrink-0 text-[var(--text-muted)]" strokeWidth={2} />
    </div>
  );
}

const RESOURCE_CARD =
  "flex flex-col overflow-hidden rounded-[12px] border border-solid border-[var(--border-subtle)] bg-[var(--bg-primary)]";

/** `FileCard`, shortened: a thumb over the badge-and-name row. */
function FileMini({ file }: { file: SampleFile }) {
  const { icon: Icon, tint } = KIND_BADGE[file.kind];
  return (
    <div className={RESOURCE_CARD}>
      <div className="px-3 pt-3">
        <div className="h-[76px] overflow-hidden rounded-[8px] border border-solid border-[var(--border-subtle)] bg-[var(--bg-primary)] p-2.5">
          <FileBody file={file} rows={6} />
        </div>
      </div>
      <ResourceFooter
        badge={
          <span className={cn("flex size-8 shrink-0 items-center justify-center rounded-lg", tint)}>
            <Icon className="size-4" strokeWidth={2} />
          </span>
        }
        name={file.name}
        meta={tr("home.preview.addedOn", "Added Oct 30")}
      />
    </div>
  );
}

/** `FolderCard`, shortened: the 2 x 2 preview of what it holds over its name row. */
function FolderMini() {
  return (
    <div className={RESOURCE_CARD}>
      <div className="grid grid-cols-2 gap-1 p-2 pb-0">
        {sampleFiles().map((file) => (
          <div
            key={file.name}
            className="h-[44px] overflow-hidden rounded-[8px] border border-solid border-[var(--border-default)] bg-[var(--bg-primary)] p-1.5"
          >
            <FileBody file={file} rows={3} />
          </div>
        ))}
      </div>
      <ResourceFooter
        badge={
          <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-[var(--accent-blue-tint)] text-[var(--accent-blue)]">
            <Folder className="size-4" strokeWidth={2} />
          </span>
        }
        name={tr("home.preview.folder", "Rate sheets")}
        meta={tr("home.preview.fileCount", "4 files")}
      />
    </div>
  );
}

/** The Dataroom: two files fanned behind the folder that holds them. */
function DataroomPreview() {
  const files = sampleFiles();
  return (
    <Deck>
      {[
        <FileMini key="sop" file={files[0]} />,
        <FileMini key="rates" file={files[1]} />,
        <FolderMini key="folder" />,
      ]}
    </Deck>
  );
}

function sampleAgents() {
  return [
    {
      id: "setup-preview-quotes",
      iconName: "Calculator",
      color: "#0d9488",
      name: tr("home.preview.agent.quotes.name", "Quotes"),
      blurb: tr("home.preview.agent.quotes.blurb", "Prices a lane from the rate sheets and drafts the quote."),
      tags: [tr("home.preview.tag.pricing", "Pricing"), tr("home.preview.tag.sales", "Sales")],
      runs: tr("home.preview.runs", "{{count}} runs", { count: 48 }),
    },
    {
      id: "setup-preview-support",
      iconName: "Headset",
      color: "#7c3aed",
      name: tr("home.preview.agent.support.name", "Support"),
      blurb: tr("home.preview.agent.support.blurb", "Answers shipment questions from the booking files."),
      tags: [tr("home.preview.tag.customers", "Customers"), tr("home.preview.tag.tracking", "Tracking")],
      runs: tr("home.preview.runs", "{{count}} runs", { count: 112 }),
    },
    {
      id: "setup-preview-dispatch",
      iconName: "Truck",
      color: "#0284c7",
      name: tr("home.preview.agent.dispatch.name", "Dispatch"),
      blurb: tr("home.preview.agent.dispatch.blurb", "Matches each booking to the carrier's release and cut-off."),
      tags: [tr("home.preview.tag.operations", "Operations"), tr("home.preview.tag.bookings", "Bookings")],
      runs: tr("home.preview.runs", "{{count}} runs", { count: 86 }),
    },
  ];
}

/** Three Agent Library cards, exactly as the library draws them. */
function AgentDeckPreview() {
  const publisher = tr("home.preview.publisher", "you");
  const publishedOn = tr("home.preview.publishedOn", "Oct 30");
  const [a, b, c] = sampleAgents().map((agent) => (
    <AgentCard key={agent.id} publisher={publisher} publishedOn={publishedOn} blurbLines={2} {...agent} />
  ));
  return <Deck>{[a, b, c]}</Deck>;
}

// ─────────────────────────────────────────────────────────────────────────────
// Workflow: a small canvas
// ─────────────────────────────────────────────────────────────────────────────

type PreviewNode = { key: string; type: string; label: string; x: number; y: number };

/** A trigger into an agent that fans out: approval on one side, a file on the other. */
const NODE_W = 100;
const NODE_H = 34;
function previewNodes(): PreviewNode[] {
  return [
    { key: "inbox", type: "trigger", label: tr("home.preview.node.inbox", "Inbox"), x: 12, y: 83 },
    { key: "quote", type: "agent", label: tr("home.preview.node.quote", "Quote"), x: 130, y: 83 },
    { key: "approve", type: "checkpoint", label: tr("home.preview.node.approve", "Approve"), x: 248, y: 46 },
    { key: "pdf", type: "file_download", label: tr("home.preview.node.savePdf", "Save PDF"), x: 248, y: 120 },
  ];
}
const EDGES: [number, number][] = [
  [0, 1],
  [1, 2],
  [1, 3],
];

function CanvasNode({ node }: { node: PreviewNode }) {
  const Icon = NODE_TYPE_ICONS[node.type];
  return (
    <div
      className="absolute flex items-center gap-1.5 rounded-[8px] border border-solid border-[var(--border-default)] bg-[var(--bg-primary)] px-1.5 shadow-elevation-1"
      style={{ left: node.x, top: node.y, width: NODE_W, height: NODE_H }}
    >
      <span className="flex size-5 shrink-0 items-center justify-center rounded-[5px] bg-[var(--bg-tertiary)] text-[var(--text-secondary)]">
        <Icon className="size-3" strokeWidth={2} />
      </span>
      <span className="truncate text-small font-medium text-[var(--text-primary)]">{node.label}</span>
    </div>
  );
}

/** The canvas: its dot grid, then node chips joined by the canvas's own edge curve. */
function WorkflowPreview() {
  const scale = 0.56;
  const nodes = previewNodes();
  return (
    <Stage scale={scale} className="bg-[var(--bg-primary)]">
      <div
        className="absolute inset-0"
        style={{
          backgroundImage:
            "radial-gradient(circle, color-mix(in srgb, var(--text-disabled) 28%, transparent) 1px, transparent 1px)",
          backgroundSize: "14px 14px",
        }}
      />
      <svg className="absolute inset-0 size-full text-[var(--border-default)]">
        {EDGES.map(([from, to]) => {
          const a = nodes[from];
          const b = nodes[to];
          return (
            <path
              key={`${from}-${to}`}
              d={edgePath(a.x + NODE_W, a.y + NODE_H / 2, b.x, b.y + NODE_H / 2, 2)}
              stroke="currentColor"
              strokeWidth={1.25}
              fill="none"
              strokeLinecap="round"
            />
          );
        })}
      </svg>
      {nodes.map((node) => (
        <CanvasNode key={node.key} node={node} />
      ))}
    </Stage>
  );
}

const PREVIEWS: Record<OnboardingStepKey, () => ReactNode> = {
  "run-task": ComposerPreview,
  "add-knowledge": DataroomPreview,
  "create-agent": AgentDeckPreview,
  "build-workflow": WorkflowPreview,
};

/** The picture on one setup card: real components arranged to show the step. `HomeHeader` draws the window around it. */
export default function SetupStepPreviewStage({ step }: { step: OnboardingStepKey }) {
  const Preview = PREVIEWS[step];
  return <Preview />;
}
