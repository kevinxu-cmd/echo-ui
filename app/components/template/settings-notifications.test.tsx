import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import i18n from "i18next";

import { NotificationsPanelView } from "~/components/template/settings-modal";
import { KIND_PRESENTATION } from "~/components/priority/priority-presentation";
import {
  DEFAULT_NOTIFICATION_PREFS,
  type NotificationPrefs,
} from "~/utils/notification-prefs";

function label(key: string): string {
  return i18n.t(key);
}

function rowFor(title: string): HTMLElement {
  let node: HTMLElement | null = screen.getByText(title);
  while (node && node.querySelector('[role="switch"]') == null) {
    node = node.parentElement;
  }
  if (node == null) throw new Error(`no row for ${title}`);
  return node;
}

function renderPanel(prefs: NotificationPrefs = DEFAULT_NOTIFICATION_PREFS) {
  const onChange = vi.fn();
  render(<NotificationsPanelView prefs={prefs} onChange={onChange} />);
  return onChange;
}

describe("NotificationsPanelView", () => {
  it("shows the stored preference rather than a fixed default", () => {
    renderPanel({
      channels: {
        waiting: "in-app",
        failed: "off",
        severeDrift: "off",
        assistantRefusal: "in-app",
      },
      toastWorkflow: false,
    });

    expect(within(rowFor(label(KIND_PRESENTATION.waiting.labelKey))).getByRole("switch")).toBeChecked();
    expect(within(rowFor(label(KIND_PRESENTATION.failed.labelKey))).getByRole("switch")).not.toBeChecked();
    expect(within(rowFor(label(KIND_PRESENTATION.severeDrift.labelKey))).getByRole("switch")).not.toBeChecked();
    expect(
      within(rowFor(label(KIND_PRESENTATION.assistantRefusal.labelKey))).getByRole("switch"),
    ).toBeChecked();
    expect(screen.getByRole("switch", { name: "Toast workflow alerts" })).not.toBeChecked();
  });

  it.each(["waiting", "severeDrift"] as const)(
    "turning %s off reports only that channel change",
    async (kind) => {
      const user = userEvent.setup();
      const onChange = renderPanel();

      await user.click(within(rowFor(label(KIND_PRESENTATION[kind].labelKey))).getByRole("switch"));

      expect(onChange).toHaveBeenCalledWith({
        ...DEFAULT_NOTIFICATION_PREFS,
        channels: { ...DEFAULT_NOTIFICATION_PREFS.channels, [kind]: "off" },
      });
    },
  );
});
