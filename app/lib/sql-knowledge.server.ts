// Type-only stand-in for the Echo app's server module of the same name;
// components import only these types from it.

export type VerifiedQuery = {
  id: string;
  question: string;
  sql: string;
  tables: { table_id: string | null; name: string; version: number | null }[];
  source: "chat" | "workflow_run" | "seed";
  created_by: string | null;
  created_at: string;
  can_delete: boolean;
};
