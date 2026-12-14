import { Bot, MessageSquare, Workflow, type LucideIcon } from "lucide-react";

import type { SearchSourceKey } from "~/lib/search-model";

export const PIN_ITEM_TYPES = ["agent", "chat", "workflow"] as const;

export type PinItemType = (typeof PIN_ITEM_TYPES)[number];

export type PinLabel = { itemType: PinItemType; itemId: string; title: string };

export const PIN_TYPE_META: Record<
  PinItemType,
  { icon: LucideIcon; iconName: string; searchKind: SearchSourceKey }
> = {
  agent: { icon: Bot, iconName: "Bot", searchKind: "agents" },
  chat: { icon: MessageSquare, iconName: "MessageSquare", searchKind: "chats" },
  workflow: { icon: Workflow, iconName: "Workflow", searchKind: "workflows" },
};

export function isPinItemType(value: unknown): value is PinItemType {
  return typeof value === "string" && (PIN_ITEM_TYPES as readonly string[]).includes(value);
}

export function pinKey(itemType: PinItemType, itemId: string): string {
  return `${itemType}:${itemId}`;
}

export function pinHref(pin: Pick<PinLabel, "itemType" | "itemId">): string {
  const id = encodeURIComponent(pin.itemId);
  switch (pin.itemType) {
    case "agent":
      return `/agent-library/${id}`;
    case "chat":
      return `/chat/${id}`;
    case "workflow":
      return `/workflow/${id}`;
  }
}
