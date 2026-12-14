import type { Meta, StoryObj } from "@storybook/react-vite";

import { AlreadyCrawledDialog } from "./dataroom-already-crawled-dialog";

const meta = {
  title: "Features/Dataroom/AlreadyCrawledDialog",
  component: AlreadyCrawledDialog,
  args: {
    info: {
      document_id: "doc-1",
      document_name: "Pricing - Northwind docs",
      folder_id: "research",
      folder_name: "Research",
      url: "https://docs.northwind.example/pricing",
    },
    onClose: () => {},
    onNavigate: () => {},
  },
} satisfies Meta<typeof AlreadyCrawledDialog>;
export default meta;

type Story = StoryObj<typeof meta>;

export const InAFolder: Story = {};

/** The earlier crawl's file is gone, so there is nowhere to go. */
export const NoFile: Story = {
  args: { info: { document_id: "", document_name: "", folder_id: "", folder_name: "", url: "https://docs.northwind.example/pricing" } },
};
