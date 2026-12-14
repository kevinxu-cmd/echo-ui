import assert from "node:assert/strict";
import { test } from "node:test";

import { parseStoryFile, sentenceCase } from "./stories.mjs";

const BUTTON = `
import type { Meta, StoryObj } from "@storybook/react-vite";
import { Button } from "./button";

const meta = {
  title: "Atoms/Button",
  component: Button,
  args: { children: "Button" },
  parameters: { docs: { story: { height: 200 } } },
} satisfies Meta<typeof Button>;
export default meta;

type Story = StoryObj<typeof meta>;

/** Playground for the controls panel. */
export const Playground: Story = { tags: ["!docs"] };

/**
 * One primary button per view.
 * Use {{ secondary }} beside it, not <Button> twice.
 */
export const Variants: Story = {
  name: "All variants",
  render: () => (
    <div className="flex gap-2">
      <Button variant="primary">Primary</Button>
    </div>
  ),
};

export const Secondary: Story = { args: { variant: "secondary", disabled: true } };

export const WithRows: Story = { args: { rows: ROWS } };

export const Tall: Story = { parameters: { docs: { story: { height: "420px" } } } };

export const Block: Story = {
  render: function Render() {
    const label = "Save";
    return <Button>{label}</Button>;
  },
};
`;

const parsed = parseStoryFile(BUTTON, "button.stories.tsx");
const byName = Object.fromEntries(parsed.stories.map((s) => [s.exportName, s]));

test("reads the title and every story export in source order", () => {
  assert.equal(parsed.title, "Atoms/Button");
  assert.deepEqual(Object.keys(byName), ["Playground", "Variants", "Secondary", "WithRows", "Tall", "Block"]);
});

test("honors !docs", () => {
  assert.equal(byName.Playground.docs, false);
  assert.equal(byName.Variants.docs, true);
});

test("takes the name override, else the export name in sentence case", () => {
  assert.equal(byName.Variants.name, "All variants");
  assert.equal(byName.WithRows.name, "With rows");
});

test("keeps the JSDoc verbatim", () => {
  assert.equal(byName.Variants.description, "One primary button per view.\nUse {{ secondary }} beside it, not <Button> twice.");
  assert.equal(byName.Secondary.description, null);
});

test("shows a render function's JSX, dedented", () => {
  assert.equal(
    byName.Variants.code,
    '<div className="flex gap-2">\n  <Button variant="primary">Primary</Button>\n</div>',
  );
});

test("shows a block-bodied render function's statements", () => {
  assert.equal(byName.Block.code, 'const label = "Save";\nreturn <Button>{label}</Button>;');
});

test("synthesizes JSX for literal args, meta args first", () => {
  assert.equal(byName.Secondary.code, '<Button variant="secondary" disabled>Button</Button>');
});

test("writes an arg that is a name, not a literal, as an expression", () => {
  assert.equal(byName.WithRows.code, "<Button rows={ROWS}>Button</Button>");
});

test("reads docs.story.height from the story, else the meta", () => {
  assert.equal(byName.Tall.minHeight, 420);
  assert.equal(byName.Variants.minHeight, 200);
});

test("handles an inline default export and CSF2 function stories", () => {
  const file = parseStoryFile(
    'import { Badge } from "./badge";\nexport default { title: "Atoms/Badge", component: Badge };\nexport const Basic = () => <Badge tone="info" />;\n',
    "badge.stories.tsx",
  );
  assert.equal(file.title, "Atoms/Badge");
  assert.equal(file.stories[0].code, '<Badge tone="info" />');
});

test("meta-level !docs hides every story", () => {
  const file = parseStoryFile(
    'const meta = { title: "X", tags: ["!docs"] };\nexport default meta;\nexport const A = {};\n',
    "x.stories.tsx",
  );
  assert.equal(file.stories[0].docs, false);
});

test("sentenceCase", () => {
  assert.equal(sentenceCase("AsChildLink"), "As child link");
  assert.equal(sentenceCase("KPIRow"), "KPI row");
  assert.equal(sentenceCase("Default"), "Default");
});

test("sentenceCase keeps acronyms and proper nouns written in PascalCase", () => {
  assert.equal(sentenceCase("KpiRow"), "KPI row");
  assert.equal(sentenceCase("WithApiKey"), "With API key");
  assert.equal(sentenceCase("GoogleOauthError"), "Google OAuth error");
  assert.equal(sentenceCase("UrlOnly"), "URL only");
});

test("resolves an args spread of a same-file const, later properties winning", () => {
  const file = parseStoryFile(
    `import type { Meta, StoryObj } from "@storybook/react-vite";
import { Button } from "./button";

const meta = {
  title: "Atoms/Button",
  component: Button,
  args: { children: "Button" },
} satisfies Meta<typeof Button>;
export default meta;

type Story = StoryObj<typeof meta>;

const BASE = { variant: "primary" };

export const Secondary: Story = { args: { ...BASE, disabled: true } };
`,
    "button-spread-args.stories.tsx",
  );
  assert.equal(file.stories[0].code, '<Button variant="primary" disabled>Button</Button>');
});

test("falls back to the statement source when an args spread cannot be resolved", () => {
  const file = parseStoryFile(
    `import type { Meta, StoryObj } from "@storybook/react-vite";
import { Button } from "./button";
import { BASE_ARGS } from "./fixtures";

const meta = {
  title: "Atoms/Button",
  component: Button,
  args: { children: "Button" },
} satisfies Meta<typeof Button>;
export default meta;

type Story = StoryObj<typeof meta>;

export const Secondary: Story = { args: { ...BASE_ARGS, disabled: true } };
`,
    "button-imported-spread-args.stories.tsx",
  );
  assert.equal(file.stories[0].code, "export const Secondary: Story = { args: { ...BASE_ARGS, disabled: true } };");
});

test("a story spreading a same-file story inherits its render, and its docs tag unless re-added", () => {
  const file = parseStoryFile(
    `import type { Meta, StoryObj } from "@storybook/react-vite";
import { Button } from "./button";

const meta = {
  title: "Atoms/Button",
  component: Button,
} satisfies Meta<typeof Button>;
export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {
  tags: ["!docs"],
  render: () => <div>hi</div>,
};

export const Inherited: Story = { ...Default };

export const Redocs: Story = { ...Default, tags: ["docs"] };
`,
    "button-story-spread.stories.tsx",
  );
  const byName = Object.fromEntries(file.stories.map((s) => [s.exportName, s]));
  assert.equal(byName.Inherited.code, "<div>hi</div>");
  assert.equal(byName.Inherited.docs, false);
  assert.equal(byName.Redocs.code, "<div>hi</div>");
  assert.equal(byName.Redocs.docs, true);
});

test("an args-only story uses the meta's render instead of synthesizing JSX", () => {
  const file = parseStoryFile(
    `import type { Meta, StoryObj } from "@storybook/react-vite";
import { Button } from "./button";

const meta = {
  title: "Atoms/Button",
  component: Button,
  args: { children: "Button" },
  render: () => <div>from meta</div>,
} satisfies Meta<typeof Button>;
export default meta;

type Story = StoryObj<typeof meta>;

export const Args: Story = { args: { disabled: true } };
`,
    "button-meta-render.stories.tsx",
  );
  assert.equal(file.stories[0].code, "<div>from meta</div>");
});

test("a story's own docs tag overrides the meta's !docs, other stories keep the meta's default", () => {
  const file = parseStoryFile(
    `import type { Meta, StoryObj } from "@storybook/react-vite";
import { Button } from "./button";

const meta = {
  title: "Atoms/Button",
  component: Button,
  tags: ["!docs"],
} satisfies Meta<typeof Button>;
export default meta;

type Story = StoryObj<typeof meta>;

export const Hidden: Story = {};

export const Shown: Story = { tags: ["docs"] };
`,
    "button-meta-tags.stories.tsx",
  );
  const byName = Object.fromEntries(file.stories.map((s) => [s.exportName, s]));
  assert.equal(byName.Hidden.docs, false);
  assert.equal(byName.Shown.docs, true);
});

test("writes a method-shorthand arg as the arrow function it behaves as", () => {
  const file = parseStoryFile(
    `import type { Meta, StoryObj } from "@storybook/react-vite";
import { Button } from "./button";

const meta = {
  title: "Atoms/Button",
  component: Button,
} satisfies Meta<typeof Button>;
export default meta;

type Story = StoryObj<typeof meta>;

export const A: Story = { args: { onClick() { doStuff(); } } };

export const Typed: Story = {
  args: {
    async onSelect(
      id: string,
    ): Promise<void> {
      await save(id);
    },
  },
};
`,
    "button-method-shorthand-arg.stories.tsx",
  );
  const byName = Object.fromEntries(file.stories.map((s) => [s.exportName, s]));
  assert.equal(byName.A.code, "<Button onClick={() => { doStuff(); }} />");
  assert.equal(
    byName.Typed.code,
    ["<Button", "  onSelect={async (", "    id: string,", "  ): Promise<void> => {", "    await save(id);", "  }}", "/>"].join("\n"),
  );
});

test("keeps the story source for a method or accessor arg an arrow function cannot stand in for", () => {
  const file = parseStoryFile(
    `import type { Meta, StoryObj } from "@storybook/react-vite";
import { Button } from "./button";

const meta = { title: "Atoms/Button", component: Button } satisfies Meta<typeof Button>;
export default meta;

type Story = StoryObj<typeof meta>;

export const This: Story = { args: { onClick() { this.count++; } } };
export const Args: Story = { args: { onClick() { log(arguments); } } };
export const Generator: Story = { args: { *items() { yield 1; } } };
export const Generic: Story = { args: { format<T>(value: T) { return String(value); } } };
export const Getter: Story = { args: { label: "Save", get title() { return "Save"; } } };
`,
    "button-unprintable-args.stories.tsx",
  );
  for (const story of file.stories) {
    assert.match(story.code, new RegExp(`^export const ${story.exportName}: Story = `), story.exportName);
  }
});

test("a story's method-shorthand render (render() {}) still works", () => {
  const file = parseStoryFile(
    `import type { Meta, StoryObj } from "@storybook/react-vite";
import { Button } from "./button";

const meta = {
  title: "Atoms/Button",
  component: Button,
} satisfies Meta<typeof Button>;
export default meta;

type Story = StoryObj<typeof meta>;

export const MethodRender: Story = {
  render() {
    return <Button />;
  },
};
`,
    "button-method-shorthand-render.stories.tsx",
  );
  assert.equal(file.stories[0].code, "return <Button />;");
});

test("writes a shorthand arg as the name it stands for", () => {
  const file = parseStoryFile(
    `import type { Meta, StoryObj } from "@storybook/react-vite";
import { UserMenu } from "./user-menu";

const items = [{ label: "Profile" }];

const meta = {
  title: "Organisms/UserMenu",
  component: UserMenu,
  args: { name: "Maya", items },
} satisfies Meta<typeof UserMenu>;
export default meta;

type Story = StoryObj<typeof meta>;

export const Closed: Story = {};
`,
    "user-menu-shorthand-meta-arg.stories.tsx",
  );
  assert.equal(file.stories[0].code, '<UserMenu name="Maya" items={items} />');

  const story = parseStoryFile(
    `import type { Meta, StoryObj } from "@storybook/react-vite";
import { Menu } from "./menu";

const meta = { title: "Molecules/Menu", component: Menu } satisfies Meta<typeof Menu>;
export default meta;

type Story = StoryObj<typeof meta>;

const trigger = <button type="button">Open</button>;

export const Default: Story = { args: { trigger, label: "Actions" } };
`,
    "menu-shorthand-story-arg.stories.tsx",
  );
  assert.equal(story.stories[0].code, '<Menu trigger={trigger} label="Actions" />');
});

test("writes member access, calls, and objects built from other values as expressions", () => {
  const file = parseStoryFile(
    `import type { Meta, StoryObj } from "@storybook/react-vite";
import { Building2 } from "lucide-react";
import { RunRow } from "./run-row";

const RUN = { id: "run-1", createdBy: "me" };
const FIXTURES = { now: 1_700_000_000_000 };

const meta = {
  title: "Features/Runs/RunRow",
  component: RunRow,
  args: { run: RUN, nowMs: FIXTURES.now, icon: Building2 },
} satisfies Meta<typeof RunRow>;
export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const SomeoneElses: Story = { args: { run: { ...RUN, createdBy: "someone-else" } } };

export const Stats: Story = {
  args: {
    stats: stats({
      total: 41,
      succeeded: 41,
    }),
    steps: RUN.steps.slice(0, 3),
  },
};
`,
    "run-row-expression-args.stories.tsx",
  );
  const byName = Object.fromEntries(file.stories.map((s) => [s.exportName, s]));
  assert.equal(byName.Default.code, "<RunRow run={RUN} nowMs={FIXTURES.now} icon={Building2} />");
  assert.equal(
    byName.SomeoneElses.code,
    ["<RunRow", '  run={{ ...RUN, createdBy: "someone-else" }}', "  nowMs={FIXTURES.now}", "  icon={Building2}", "/>"].join("\n"),
  );
  assert.equal(
    byName.Stats.code,
    [
      "<RunRow",
      "  run={RUN}",
      "  nowMs={FIXTURES.now}",
      "  icon={Building2}",
      "  stats={stats({",
      "    total: 41,",
      "    succeeded: 41,",
      "  })}",
      "  steps={RUN.steps.slice(0, 3)}",
      "/>",
    ].join("\n"),
  );
});

test("writes children given as a name between the tags, in braces", () => {
  const file = parseStoryFile(
    `import type { Meta, StoryObj } from "@storybook/react-vite";
import { Button } from "./button";

const meta = { title: "Atoms/Button", component: Button } satisfies Meta<typeof Button>;
export default meta;

type Story = StoryObj<typeof meta>;

const LABEL = "Save";
const children = <strong>Save</strong>;

export const Named: Story = { args: { variant: "primary", children: LABEL } };
export const Shorthand: Story = { args: { children } };
`,
    "button-children-names.stories.tsx",
  );
  const byName = Object.fromEntries(file.stories.map((s) => [s.exportName, s]));
  assert.equal(byName.Named.code, '<Button variant="primary">{LABEL}</Button>');
  assert.equal(byName.Shorthand.code, "<Button>{children}</Button>");
});

test("a story's args given as a same-file const, or spreading one, synthesize their names as expressions", () => {
  const file = parseStoryFile(
    `import type { Meta, StoryObj } from "@storybook/react-vite";
import { LogsOverview } from "./logs-overview";

const meta = { title: "Features/Logs/Overview", component: LogsOverview } satisfies Meta<typeof LogsOverview>;
export default meta;

type Story = StoryObj<typeof meta>;

const BASE = { rollups: ROLLUPS, loading: false };
const args = { ...BASE, loading: true };

export const Attention: Story = { args: BASE };
export const Partial: Story = { args: { ...BASE, waitingRuns: [] } };
export const Loading: Story = { args };
`,
    "logs-overview-args-const.stories.tsx",
  );
  const byName = Object.fromEntries(file.stories.map((s) => [s.exportName, s]));
  assert.equal(byName.Attention.code, "<LogsOverview rollups={ROLLUPS} loading={false} />");
  assert.equal(byName.Partial.code, "<LogsOverview rollups={ROLLUPS} loading={false} waitingRuns={[]} />");
  assert.equal(byName.Loading.code, "<LogsOverview rollups={ROLLUPS} loading />");
});

test("keeps the story source when an arg's name is not one JSX can write", () => {
  const file = parseStoryFile(
    `import type { Meta, StoryObj } from "@storybook/react-vite";
import { Button } from "./button";

const meta = { title: "Atoms/Button", component: Button } satisfies Meta<typeof Button>;
export default meta;

type Story = StoryObj<typeof meta>;

export const Hyphen: Story = { args: { "aria-label": "Save", "data-state": "open" } };
export const Spaced: Story = { args: { "two words": "Save" } };
export const Numeric: Story = { args: { 1: "Save" } };
export const Computed: Story = { args: { [KEY]: "Save" } };
`,
    "button-arg-names.stories.tsx",
  );
  const byName = Object.fromEntries(file.stories.map((s) => [s.exportName, s]));
  assert.equal(byName.Hyphen.code, '<Button aria-label="Save" data-state="open" />');
  assert.equal(byName.Spaced.code, 'export const Spaced: Story = { args: { "two words": "Save" } };');
  assert.equal(byName.Numeric.code, 'export const Numeric: Story = { args: { 1: "Save" } };');
  assert.equal(byName.Computed.code, 'export const Computed: Story = { args: { [KEY]: "Save" } };');
});

test("falls back to the statement source when the meta's args spread cannot be resolved", () => {
  const file = parseStoryFile(
    `import type { Meta, StoryObj } from "@storybook/react-vite";
import { Button } from "./button";
import { BASE_ARGS } from "./fixtures";

const meta = {
  title: "Atoms/Button",
  component: Button,
  args: { ...BASE_ARGS, children: "Button" },
} satisfies Meta<typeof Button>;
export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const Imported: Story = { args: IMPORTED_ARGS };
`,
    "button-meta-imported-spread-args.stories.tsx",
  );
  assert.equal(file.stories[0].code, "export const Default: Story = {};");
  assert.equal(file.stories[1].code, "export const Imported: Story = { args: IMPORTED_ARGS };");
});

test("a story's shorthand args, render, tags, name, and height resolve to same-file consts", () => {
  const file = parseStoryFile(
    `import type { Meta, StoryObj } from "@storybook/react-vite";
import { Button } from "./button";

const meta = {
  title: "Atoms/Button",
  component: Button,
  args: { children: "Button" },
} satisfies Meta<typeof Button>;
export default meta;

type Story = StoryObj<typeof meta>;

const args = { variant: "secondary" };
const render = () => <div>shared</div>;
const tags = ["!docs"];
const name = "Shared name";
const MENU_HEIGHT = 264;

export const SharedArgs: Story = { args };
export const SharedRender: Story = { render };
export const SharedTags: Story = { tags };
export const SharedName: Story = { name, parameters: { docs: { story: { height: MENU_HEIGHT } } } };
`,
    "button-shorthand-story-fields.stories.tsx",
  );
  const byName = Object.fromEntries(file.stories.map((s) => [s.exportName, s]));
  assert.equal(byName.SharedArgs.code, '<Button variant="secondary">Button</Button>');
  assert.equal(byName.SharedRender.code, "<div>shared</div>");
  assert.equal(byName.SharedTags.docs, false);
  assert.equal(byName.SharedName.name, "Shared name");
  assert.equal(byName.SharedName.minHeight, 264);
});

test("a render the parser cannot read falls back to the story source, not to synthesized JSX", () => {
  const file = parseStoryFile(
    `import type { Meta, StoryObj } from "@storybook/react-vite";
import { Button } from "./button";
import { renderInFrame } from "./fixtures";

const meta = {
  title: "Atoms/Button",
  component: Button,
  args: { children: "Button" },
} satisfies Meta<typeof Button>;
export default meta;

type Story = StoryObj<typeof meta>;

export const Framed: Story = { render: renderInFrame };
`,
    "button-imported-render.stories.tsx",
  );
  assert.equal(file.stories[0].code, "export const Framed: Story = { render: renderInFrame };");
});

const MULTILINE = `import type { Meta, StoryObj } from "@storybook/react-vite";
import { Button } from "./button";
import { HoverCard } from "./hover-card";

const meta = {
  title: "Molecules/HoverCard",
  component: HoverCard,
} satisfies Meta<typeof HoverCard>;
export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {
  args: {
    openDelay: 0,
    content: (
      <div className="flex items-center gap-2">
        <span className="truncate font-medium">Sam Okafor</span>
      </div>
    ),
    children: (
      <Button variant="outline" size="sm">
        Support Escalation
      </Button>
    ),
  },
};

export const Inline: Story = {
  args: {
    content: <div>
      <span>Sam Okafor</span>
    </div>,
    children: "Sam Okafor",
  },
};

export const Rows: Story = {
  args: {
    rows: [
      { id: "a", label: "Alpha" },
      { id: "b", label: "Beta" },
    ],
    style: {
      width: 240,
    },
    onOpenChange: (open) => {
      console.log(open);
    },
  },
};

export const Long: Story = {
  args: { title: "A title long enough to push the opening tag past eighty columns", disabled: true },
};

export const Note: Story = {
  args: {
    content: \`First line
      stays as written\`,
  },
};
`;

test("re-indents multi-line args under their attribute, like hand-formatted JSX", () => {
  const file = parseStoryFile(MULTILINE, "hover-card-multiline.stories.tsx");
  const byName = Object.fromEntries(file.stories.map((s) => [s.exportName, s]));
  assert.equal(
    byName.Default.code,
    [
      "<HoverCard",
      "  openDelay={0}",
      "  content={",
      '    <div className="flex items-center gap-2">',
      '      <span className="truncate font-medium">Sam Okafor</span>',
      "    </div>",
      "  }",
      ">",
      '  <Button variant="outline" size="sm">',
      "    Support Escalation",
      "  </Button>",
      "</HoverCard>",
    ].join("\n"),
  );
  assert.equal(
    byName.Inline.code,
    ["<HoverCard", "  content={", "    <div>", "      <span>Sam Okafor</span>", "    </div>", "  }", ">", "  Sam Okafor", "</HoverCard>"].join("\n"),
  );
  assert.equal(
    byName.Rows.code,
    [
      "<HoverCard",
      "  rows={[",
      '    { id: "a", label: "Alpha" },',
      '    { id: "b", label: "Beta" },',
      "  ]}",
      "  style={{",
      "    width: 240,",
      "  }}",
      "  onOpenChange={(open) => {",
      "    console.log(open);",
      "  }}",
      "/>",
    ].join("\n"),
  );
});

test("breaks a long opening tag one attribute per line, closing at the tag's own indent", () => {
  const file = parseStoryFile(MULTILINE, "hover-card-multiline.stories.tsx");
  const long = file.stories.find((s) => s.exportName === "Long");
  assert.equal(
    long.code,
    ["<HoverCard", '  title="A title long enough to push the opening tag past eighty columns"', "  disabled", "/>"].join("\n"),
  );
});

test("keeps a multi-line template literal's text exactly as written", () => {
  const file = parseStoryFile(MULTILINE, "hover-card-multiline.stories.tsx");
  const note = file.stories.find((s) => s.exportName === "Note");
  assert.equal(note.code, ["<HoverCard", "  content={`First line", "      stays as written`}", "/>"].join("\n"));
});

test("writes a string JSX would decode, trim, or fail to parse as an expression", () => {
  const file = parseStoryFile(
    `import type { Meta, StoryObj } from "@storybook/react-vite";
import { Button } from "./button";

const meta = { title: "Atoms/Button", component: Button } satisfies Meta<typeof Button>;
export default meta;

type Story = StoryObj<typeof meta>;

export const Compare: Story = { args: { title: "Tom &amp; Jerry", children: "a < b" } };
export const Padded: Story = { args: { title: 'Say "hi"', children: " Save " } };
`,
    "button-string-args.stories.tsx",
  );
  const byName = Object.fromEntries(file.stories.map((s) => [s.exportName, s]));
  assert.equal(byName.Compare.code, '<Button title={"Tom &amp; Jerry"}>{"a < b"}</Button>');
  assert.equal(byName.Padded.code, `<Button title={'Say "hi"'}>{" Save "}</Button>`);
});

test("a render borrowed from another same-file story shows that story's render", () => {
  const file = parseStoryFile(
    `import type { Meta, StoryObj } from "@storybook/react-vite";
import { Help } from "./help";

const meta = { title: "Features/Help", component: Help } satisfies Meta<typeof Help>;
export default meta;

type Story = StoryObj<typeof meta>;

export const Content: Story = {
  render: (args) => (
    <div className="w-[296px]">
      <Help {...args} />
    </div>
  ),
};

export const CustomTitle: Story = { args: { title: "Who can use this agent?" }, render: Content.render };

export const Loop: Story = { render: Loop.render };
`,
    "help-borrowed-render.stories.tsx",
  );
  const byName = Object.fromEntries(file.stories.map((s) => [s.exportName, s]));
  assert.equal(byName.CustomTitle.code, '<div className="w-[296px]">\n  <Help {...args} />\n</div>');
  assert.equal(byName.Loop.code, "export const Loop: Story = { render: Loop.render };");
});
