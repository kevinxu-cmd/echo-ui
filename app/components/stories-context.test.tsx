import type { Meta } from "@storybook/react-vite";
import { composeStory, setProjectAnnotations } from "@storybook/react-vite";
import { render, screen } from "@testing-library/react";
import { useTranslation } from "react-i18next";
import { MemoryRouter, useLocation } from "react-router";
import { beforeAll, describe, expect, it, vi } from "vitest";

import preview from "../../.storybook/preview";
import enCommon from "../../public/locales/en/common.json";
import zhTwCommon from "../../public/locales/zh-TW/common.json";

const annotations = setProjectAnnotations([preview]);
beforeAll(annotations.beforeAll);

const zhTw = zhTwCommon as Record<string, string>;

// Any plain entry the two languages word differently works; skip ones with
// interpolation so the rendered text is exact.
const [KEY, ENGLISH] = Object.entries(enCommon as Record<string, string>).find(
  ([key, value]) =>
    typeof value === "string" && value.length > 3 && !value.includes("{{") && typeof zhTw[key] === "string" && zhTw[key] !== value,
)!;

function Translated() {
  const { t } = useTranslation();
  return <p>{t(KEY)}</p>;
}

function Where() {
  return <p data-testid="where">{useLocation().pathname}</p>;
}

const meta = { title: "Test/Context" } satisfies Meta;

describe("shared story context", () => {
  it("renders English copy, not translation keys", () => {
    const Story = composeStory({ render: () => <Translated /> }, meta);
    render(<Story />);
    expect(screen.getByText(ENGLISH)).toBeInTheDocument();
  });

  it("renders the language the locale global picks, and back", () => {
    const Chinese = composeStory({ render: () => <Translated /> }, meta, { initialGlobals: { locale: "zh-TW" } });
    const first = render(<Chinese />);
    expect(screen.getByText(zhTw[KEY])).toBeInTheDocument();
    expect(document.documentElement.lang).toBe("zh-TW");
    first.unmount();

    const English = composeStory({ render: () => <Translated /> }, meta);
    render(<English />);
    expect(screen.getByText(ENGLISH)).toBeInTheDocument();
    expect(document.documentElement.lang).toBe("en");
  });

  it("puts every story inside a router at / by default", () => {
    const Story = composeStory({ render: () => <Where /> }, meta);
    render(<Story />);
    expect(screen.getByTestId("where")).toHaveTextContent(/^\/$/);
  });

  it("starts the router where parameters.router says", () => {
    const Story = composeStory(
      { render: () => <Where />, parameters: { router: { initialEntries: ["/agents/1"] } } },
      meta,
    );
    render(<Story />);
    expect(screen.getByTestId("where")).toHaveTextContent("/agents/1");
  });

  it("lets a story that throws fail, rather than render the router's error page", () => {
    // The smoke test and the docs' "Preview unavailable" frame both rely on a
    // broken story throwing past the shared router.
    const Broken = composeStory(
      {
        render: () => {
          throw new Error("broken story");
        },
      },
      meta,
    );
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      expect(() => render(<Broken />)).toThrow("broken story");
    } finally {
      consoleError.mockRestore();
    }
    expect(screen.queryByText(/Unexpected Application Error/)).toBeNull();
  });

  it("lets a story opt out with parameters.router = false", () => {
    const Story = composeStory(
      {
        render: () => (
          <MemoryRouter initialEntries={["/own"]}>
            <Where />
          </MemoryRouter>
        ),
        parameters: { router: false },
      },
      meta,
    );
    render(<Story />);
    expect(screen.getByTestId("where")).toHaveTextContent("/own");
  });

  it("drops the full-height wrapper when embedded", () => {
    const Embedded = composeStory({ render: () => <p>embedded</p> }, meta, {
      initialGlobals: { embed: true },
    });
    const { container } = render(<Embedded />);
    expect(container.querySelector(".min-h-screen")).toBeNull();

    const Standalone = composeStory({ render: () => <p>standalone</p> }, meta);
    const second = render(<Standalone />);
    expect(second.container.querySelector(".min-h-screen")).not.toBeNull();
  });

  it("applies the theme global to the document", () => {
    const Dark = composeStory({ render: () => <p>dark</p> }, meta, {
      initialGlobals: { theme: "dark" },
    });
    render(<Dark />);
    expect(document.documentElement.dataset.theme).toBe("dark");
  });
});
