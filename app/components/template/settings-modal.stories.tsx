import { useEffect, useState } from "react";
import type { Decorator, Meta, StoryObj } from "@storybook/react-vite";
import { createMemoryRouter, RouterProvider } from "react-router";

import { emptySearchResponse } from "~/lib/search-model";
import { DEFAULT_NOTIFICATION_PREFS } from "~/utils/notification-prefs";
import { GlobalSearchModal } from "./global-search-modal";
import { SettingsModal } from "./settings-modal";

/* ------------------------------------------------------------------ */
/* Fixtures                                                             */
/* ------------------------------------------------------------------ */

const DAY = 86_400_000;
const ago = (ms: number) => new Date(Date.now() - ms).toISOString();

const MEMBERS = [
  { id: "u1", first: "Sam", last: "Rivera", admin: true, teams: [{ team_id: "t1", is_team_admin: true }] },
  { id: "u2", first: "Ada", last: "Lovelace", admin: false, teams: [{ team_id: "t1", is_team_admin: false }] },
  {
    id: "u3",
    first: "Grace",
    last: "Hopper",
    admin: false,
    teams: [
      { team_id: "t1", is_team_admin: false },
      { team_id: "t2", is_team_admin: true },
    ],
  },
  { id: "u4", first: "Alan", last: "Turing", admin: false, disabled: true, teams: [] },
  { id: "u5", first: "Katherine", last: "Johnson", admin: true, teams: [] },
  { id: "u6", first: "Edsger", last: "Dijkstra", admin: false, teams: [{ team_id: "t2", is_team_admin: false }] },
  { id: "u7", first: "Barbara", last: "Liskov", admin: false, teams: [{ team_id: "t1", is_team_admin: false }] },
].map((m, index) => ({
  user_id: m.id,
  email: `${m.first.toLowerCase()}@northwind.io`,
  first_name: m.first,
  last_name: m.last,
  display_name: null,
  is_admin: m.admin,
  disabled: m.disabled ?? false,
  added_by: null,
  added_at: ago((index + 2) * 37 * DAY),
  teams: m.teams,
}));

const TEAMS = [
  { id: "t1", org_id: "o1", name: "Customer Success", created_at: ago(120 * DAY) },
  { id: "t2", org_id: "o1", name: "Platform", created_at: ago(90 * DAY) },
];

const API_KEYS = [
  {
    id: "k1",
    name: "Production",
    key_prefix: "em_live_4f2a",
    user_id: "u1",
    created_at: ago(24 * DAY),
    last_used_at: ago(2 * 3_600_000),
    revoked_at: null,
  },
  {
    id: "k2",
    name: "CI/CD",
    key_prefix: "em_live_81c0",
    user_id: "u1",
    created_at: ago(61 * DAY),
    last_used_at: null,
    revoked_at: null,
  },
];

const ORG = {
  org_id: "o1",
  org_name: "Northwind",
  tier: "pro",
  user_id: "u1",
  is_org_admin: true,
  document_ingestion_mode: "hybrid",
  document_ocr_model: "gpt-4o-mini",
  document_ocr_threshold: 0.8,
  teams: [{ team_id: "t1", name: "Customer Success", is_team_admin: true, added_at: ago(100 * DAY) }],
};

const LIMITS = {
  tier: "pro",
  member_count: 7,
  member_limit: 25,
  total_pages: 1830,
  page_limit: 5000,
  inference_limit_usd: 20,
  per_user_inference: [{ user_id: "u1", input_tokens: 812_000, completion_tokens: 91_000, cost_usd: 6.42 }],
  crawl_count: 12,
  crawl_limit: 50,
};

function searchBody() {
  const body = emptySearchResponse("");
  body.sources.chats = {
    rows: [
      {
        id: "c1",
        kind: "chats",
        title: "Q3 renewal risk review",
        meta: "Renewal Risk Analyst",
        href: "/chats/c1",
        glyph: { icon: "Activity", color: "#e0401e" },
        at: Date.now() - 4 * 60_000,
      },
    ],
    total: 1,
    state: "ok",
  };
  return body;
}

/** Writes settle after this long, so a busy state stays on screen long enough to see. */
const WRITE_DELAY_MS = 1500;

function respond(url: string, method: string): unknown {
  if (method !== "GET") {
    if (url === "/api/api-keys" && method === "POST") {
      return {
        ok: true,
        data: {
          id: "k3",
          name: "Staging",
          key_prefix: "em_live_9c1d",
          raw_key: "em_live_9c1d7a2e5b8f40c6a1d3e9b7f2c4a6d8e0b1",
          created_at: new Date().toISOString(),
        },
      };
    }
    if (url === "/api/entity/teams" && method === "POST") {
      return { ok: true, data: { id: "t3", name: "Research", created_at: new Date().toISOString() } };
    }
    return { ok: true, data: {} };
  }
  if (url === "/api/entity/org") return { ok: true, data: ORG };
  if (url === "/api/entity/members") return { ok: true, data: { org_id: "o1", tier: "pro", member_limit: 25, items: MEMBERS } };
  if (url === "/api/entity/teams") return { ok: true, data: { org_id: "o1", tier: "pro", items: TEAMS } };
  if (url === "/api/api-keys") return { ok: true, data: { items: API_KEYS } };
  if (url.startsWith("/api/api-keys/")) return { ok: true, data: { items: API_KEYS.slice(0, 1) } };
  if (url === "/api/limits") return { ok: true, data: LIMITS };
  if (url.startsWith("/api/search")) return searchBody();
  return null;
}

if (typeof window !== "undefined") {
  const original = window.fetch.bind(window);
  window.fetch = ((input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const method = (init?.method ?? "GET").toUpperCase();
    const body = respond(url, method);
    if (body == null) return original(input as RequestInfo, init);
    const reply = () => Response.json(body);
    if (method === "GET") return Promise.resolve(reply());
    return new Promise<Response>((resolve) => window.setTimeout(() => resolve(reply()), WRITE_DELAY_MS));
  }) as typeof window.fetch;
}

/* ------------------------------------------------------------------ */
/* Harness                                                              */
/* ------------------------------------------------------------------ */

type HarnessProps = {
  /** The nav label to open, as the sidebar shows it. */
  section: string;
  /** Opens the global search over Settings, as Cmd+K does from anywhere in the app. */
  search?: boolean;
};

/** The app sidebar's Cmd+K toggle, reduced to the overlay it opens. */
function SearchLayer() {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const timer = window.setTimeout(() => setOpen(true), 400);
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key === "k") {
        event.preventDefault();
        setOpen((current) => !current);
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("keydown", onKey);
    };
  }, []);
  return <GlobalSearchModal open={open} onClose={() => setOpen(false)} />;
}

/**
 * Settings keeps its section as internal state and always opens on Profile,
 * so the story clicks the sidebar item once the panel is up, as a person would.
 */
function Harness({ section, search = false }: HarnessProps) {
  const [open, setOpen] = useState(true);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      Array.from(document.querySelectorAll<HTMLButtonElement>("aside nav button"))
        .find((button) => button.textContent?.trim() === section)
        ?.click();
    }, 50);
    return () => window.clearTimeout(timer);
  }, [section]);

  return (
    <>
      {/* Reopens Settings after it closes; hidden while it is open so captures match the app. */}
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={open ? "sr-only" : "rounded-[8px] border border-solid border-border-default px-3 py-1.5 text-small"}
      >
        Open settings
      </button>
      <SettingsModal
        open={open}
        onClose={() => setOpen(false)}
        user={{ firstName: "Sam", lastName: "Rivera", email: "sam@northwind.io" }}
      />
      {search ? <SearchLayer /> : null}
    </>
  );
}

// Settings reads the root loader (theme, font, locale, notification prefs) and
// submits through fetchers, so it needs a data router with a "root" route.
const withRouter: Decorator = (Story) => {
  const router = createMemoryRouter([
    {
      id: "root",
      path: "*",
      element: <Story />,
      loader: () => ({
        themePref: document.documentElement.dataset.theme === "dark" ? "dark" : "light",
        fontPref: "dm-sans",
        locale: "en",
        notificationPrefs: DEFAULT_NOTIFICATION_PREFS,
      }),
    },
  ]);
  return <RouterProvider router={router} />;
};

const meta = {
  title: "Features/Template/SettingsModal",
  component: Harness,
  decorators: [withRouter],
  // These stories mount their own router.
  parameters: { layout: "fullscreen", router: false },
  args: { section: "Profile" },
} satisfies Meta<typeof Harness>;
export default meta;

type Story = StoryObj<typeof meta>;

export const Profile: Story = {};
export const Appearance: Story = { args: { section: "Appearance" } };
export const Security: Story = { args: { section: "Security" } };
export const ApiKeys: Story = { args: { section: "API Keys" } };
export const Notifications: Story = { args: { section: "Notifications" } };
export const General: Story = { args: { section: "General" } };
/** Members: stat cards, filters, the table with its role and row menus, and the bulk bar on selection. */
export const Members: Story = { args: { section: "Members" } };
export const Teams: Story = { args: { section: "Teams" } };
export const Dataroom: Story = { args: { section: "Dataroom" } };
export const Usage: Story = { args: { section: "Usage" } };
/** Cmd+K over Settings: the search overlay stacks on top, and Escape closes only the search. */
export const SearchOverSettings: Story = { args: { section: "Members", search: true } };
