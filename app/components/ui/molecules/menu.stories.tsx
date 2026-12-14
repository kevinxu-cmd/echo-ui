import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { Copy, FolderInput, Pencil, Share2, Trash2 } from "lucide-react";
import { expect, userEvent, within } from "storybook/test";

import { Button } from "../atoms/button";
import {
  Menu,
  MenuContent,
  MenuItem,
  MenuLabel,
  MenuRadioGroup,
  MenuRadioItem,
  MenuScroll,
  MenuSeparator,
  MenuSub,
  MenuSubContent,
  MenuSubTrigger,
  MenuSwitchItem,
  MenuTrigger,
} from "./menu";

const meta = {
  title: "Molecules/Menu",
  component: Menu,
} satisfies Meta<typeof Menu>;
export default meta;

type Story = StoryObj<typeof meta>;

// Open by default so the content is visible on the canvas without interaction.
export const Open: Story = {
  render: () => (
    <Menu defaultOpen>
      <MenuTrigger asChild>
        <Button variant="outline">Open menu</Button>
      </MenuTrigger>
      <MenuContent align="start">
        <MenuLabel>Actions</MenuLabel>
        <MenuItem icon={<Pencil aria-hidden />}>Rename</MenuItem>
        <MenuItem icon={<Copy aria-hidden />} shortcut="⌘D">
          Duplicate
        </MenuItem>
        <MenuItem icon={<Share2 aria-hidden />}>Share</MenuItem>
        <MenuSeparator />
        <MenuItem icon={<Trash2 aria-hidden />} destructive>
          Delete
        </MenuItem>
      </MenuContent>
    </Menu>
  ),
};

const CITIES = [
  "Amsterdam",
  "Berlin",
  "Copenhagen",
  "Dublin",
  "Edinburgh",
  "Florence",
  "Geneva",
  "Helsinki",
  "Istanbul",
  "Jakarta",
  "Kyoto",
  "Lisbon",
  "Munich",
  "Nairobi",
];

/**
 * Nesting keeps the resting panel short however long the lists behind it grow,
 * and the section past ten rows scrolls instead of running off the viewport.
 */
export const Nested: Story = {
  render: function NestedMenu() {
    const [kind, setKind] = useState("all");
    const [city, setCity] = useState("Amsterdam");
    const [mine, setMine] = useState(false);
    return (
      <Menu defaultOpen>
        <MenuTrigger asChild>
          <Button variant="outline">Filters</Button>
        </MenuTrigger>
        <MenuContent align="start" className="w-60">
          <MenuSub>
            <MenuSubTrigger hint={kind === "all" ? undefined : kind}>Kind</MenuSubTrigger>
            <MenuSubContent className="w-52">
              <MenuRadioGroup value={kind} onValueChange={setKind}>
                {["all", "Chatbot", "Tool agent"].map((value) => (
                  <MenuRadioItem key={value} value={value} onSelect={(event) => event.preventDefault()}>
                    {value === "all" ? "All kinds" : value}
                  </MenuRadioItem>
                ))}
              </MenuRadioGroup>
            </MenuSubContent>
          </MenuSub>
          <MenuSub>
            <MenuSubTrigger hint={city}>City</MenuSubTrigger>
            <MenuSubContent className="w-52">
              <MenuRadioGroup value={city} onValueChange={setCity}>
                <MenuScroll>
                  {CITIES.map((name) => (
                    <MenuRadioItem key={name} value={name} onSelect={(event) => event.preventDefault()}>
                      {name}
                    </MenuRadioItem>
                  ))}
                </MenuScroll>
              </MenuRadioGroup>
            </MenuSubContent>
          </MenuSub>
          <MenuSeparator />
          <MenuSwitchItem checked={mine} onCheckedChange={(next) => setMine(next === true)}>
            Owned by me
          </MenuSwitchItem>
        </MenuContent>
      </Menu>
    );
  },
};

export const Closed: Story = {
  render: () => (
    <Menu>
      <MenuTrigger asChild>
        <Button variant="outline">Open menu</Button>
      </MenuTrigger>
      <MenuContent align="start">
        <MenuItem icon={<Pencil aria-hidden />}>Rename</MenuItem>
        <MenuItem icon={<Copy aria-hidden />}>Duplicate</MenuItem>
        <MenuSeparator />
        <MenuItem icon={<Trash2 aria-hidden />} destructive>
          Delete
        </MenuItem>
      </MenuContent>
    </Menu>
  ),
};

const FOLDERS = [
  { id: "root", label: "Data Room" },
  { id: "finance", label: "Data Room / Finance / Quarterly reports / 2026 / Board pack drafts" },
  { id: "legal", label: "Data Room / Legal" },
];

/**
 * A submenu of pickable destinations, as the dataroom "Move to" uses it: the
 * current folder is the checked row, long paths wrap (`truncate={false}`)
 * inside the capped panel, and a submenu with nowhere to go is disabled.
 * The play step hovers "Move to" so the nested panel shows on load.
 */
export const Submenu: Story = {
  play: async () => {
    await userEvent.hover(await within(document.body).findByRole("menuitem", { name: "Move to" }));
    await expect(await within(document.body).findByRole("menuitemradio", { name: "Data Room" })).toBeInTheDocument();
  },
  render: () => (
    <Menu defaultOpen>
      <MenuTrigger asChild>
        <Button variant="outline">Actions</Button>
      </MenuTrigger>
      <MenuContent align="start" className="w-56">
        <MenuItem icon={<Pencil aria-hidden />}>Rename</MenuItem>
        <MenuSub>
          <MenuSubTrigger icon={<FolderInput aria-hidden />}>Move to</MenuSubTrigger>
          <MenuSubContent className="max-w-[min(320px,calc(100vw-24px))]">
            <MenuRadioGroup value="root">
              {FOLDERS.map((folder) => (
                <MenuRadioItem key={folder.id} value={folder.id} truncate={false}>
                  {folder.label}
                </MenuRadioItem>
              ))}
            </MenuRadioGroup>
          </MenuSubContent>
        </MenuSub>
        <MenuSub>
          <MenuSubTrigger icon={<Share2 aria-hidden />} disabled>
            Share to
          </MenuSubTrigger>
          <MenuSubContent />
        </MenuSub>
        <MenuSeparator />
        <MenuItem icon={<Trash2 aria-hidden />} destructive>
          Delete
        </MenuItem>
      </MenuContent>
    </Menu>
  ),
};
